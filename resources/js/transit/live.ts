import type { Arrivals } from './nearby';
import { railArrivals } from './nearby';
import { load, save } from './saved';
import type { Answer, LiveAnswer, RailAnswer, RegionIndex, StatusAnswer } from './types';

export interface LiveState {
  index: RegionIndex | null;
  arrivals: Arrivals;
  rail: RailAnswer | null;
  status: StatusAnswer | null;
  updated: Answer['updated'];
  stale: Record<string, number>;
  /** False once a refresh gets no answer, until one does. */
  online: boolean;
  /** Seconds to add to this device's clock to get the server's. */
  skew: number;
}

/** A refresh can land between the two requests. Only count down if both sources are fresh. */
function arrivalAges(rail: RailAnswer | null, live: LiveAnswer | null): Answer['updated'] {
  if (rail === null || live === null) return rail?.updated ?? live?.updated ?? {};
  const updated = { ...rail.updated };
  for (const stop of Object.keys(live.stops)) {
    const agency = stop.slice(0, stop.indexOf(':'));
    const a = updated[agency];
    const b = live.updated[agency];
    updated[agency] = a == null || b == null ? null : Math.min(a, b);
  }

  return updated;
}

export type Fetcher = (path: string) => Promise<unknown>;

/** The server says when it next has something new; ask just after, within these limits. */
const SOONEST_MS = 5_000;
const LATEST_MS = 60_000;
const AFTER_MS = 4_000;
/** With no answer, look again sooner: a tunnel can end at any moment. */
const RETRY_MS = 8_000;
const TIMEOUT_MS = 12_000;

export async function fetchJson(path: string, controller = new AbortController()): Promise<unknown> {
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(path, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Keeps one region's times fresh, and keeps the latest on the device. It starts from what is
 * saved, so there is something to show before (or without) an answer.
 */
export class LiveTimes {
  private state: LiveState;
  private listeners = new Set<() => void>();
  private stops: string[] = [];
  private lines: string[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private again = false;
  private wait = LATEST_MS;
  private stopped = true;

  constructor(private readonly region: string, private readonly fetcher: Fetcher = fetchJson) {
    const live = load<LiveAnswer>(`live:${region}`);
    const rail = load<RailAnswer>(`rail:${region}`);
    this.state = {
      index: load<RegionIndex>(`index:${region}`),
      rail,
      arrivals: { ...railArrivals(rail?.trips ?? {}), ...live?.stops },
      status: load<StatusAnswer>(`status:${region}`),
      updated: arrivalAges(rail, live),
      stale: rail?.stale ?? {},
      online: true,
      skew: 0,
    };
  }

  get = (): LiveState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  /** Which stops and pinned lines to keep fresh. A change is fetched at once. */
  watch(stops: string[], lines: string[]): void {
    if (stops.join() === this.stops.join() && lines.join() === this.lines.join()) return;
    this.stops = stops;
    this.lines = lines;
    if (!this.stopped) void this.refresh();
  }

  start(): () => void {
    this.stopped = false;
    const wake = (): void => {
      if (document.visibilityState === 'visible') void this.refresh();
    };
    const lost = (): void => this.set({ online: false });
    window.addEventListener('online', wake);
    window.addEventListener('offline', lost);
    document.addEventListener('visibilitychange', wake);
    void this.loadIndex();
    void this.refresh();

    return () => {
      this.stopped = true;
      clearTimeout(this.timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', lost);
      document.removeEventListener('visibilitychange', wake);
    };
  }

  async refresh(): Promise<void> {
    if (this.running) {
      this.again = true;

      return;
    }

    this.running = true;
    clearTimeout(this.timer);
    const base = `/api/regions/${this.region}`;
    const ids = (list: string[]): string => list.map(encodeURIComponent).join(',');
    const { stops, lines } = this;

    try {
      const [rail, live, status] = (await Promise.all([
        this.fetcher(`${base}/rail`),
        stops.length > 0 ? this.fetcher(`${base}/live?stops=${ids(stops)}`) : null,
        lines.length > 0 ? this.fetcher(`${base}/status?lines=${ids(lines)}`) : null,
      ])) as [RailAnswer, LiveAnswer | null, StatusAnswer | null];

      this.set({
        rail,
        arrivals: { ...railArrivals(rail.trips), ...live?.stops },
        status: status ?? this.state.status,
        updated: arrivalAges(rail, live),
        stale: rail.stale ?? {},
        online: true,
        skew: rail.now - Date.now() / 1000,
      });
      this.wait = Math.min(LATEST_MS, Math.max(SOONEST_MS, (rail.next - rail.now) * 1000 + AFTER_MS));
      save(`rail:${this.region}`, rail);
      if (live !== null) save(`live:${this.region}`, live);
      if (status !== null) save(`status:${this.region}`, status);
      if (this.state.index === null) void this.loadIndex();
    } catch {
      this.set({ online: false });
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        void this.refresh();
      } else if (!this.stopped) {
        this.timer = setTimeout(() => this.tick(), this.state.online ? this.wait : RETRY_MS);
      }
    }
  }

  /** A hidden app waits; `visibilitychange` starts it again. */
  private tick(): void {
    if (document.visibilityState === 'visible') void this.refresh();
  }

  private async loadIndex(): Promise<void> {
    try {
      const index = (await this.fetcher(`/api/regions/${this.region}/index`)) as RegionIndex;
      this.set({ index });
      save(`index:${this.region}`, index);
    } catch {
      // The saved one still works; without one, the next refresh that succeeds asks again.
    }
  }

  private set(change: Partial<LiveState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
