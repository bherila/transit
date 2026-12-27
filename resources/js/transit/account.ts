import { canonical } from './lines';
import { load, save } from './saved';
import type { Direction } from './types';

export type Pins = Record<string, string[]>;
export interface PinTarget {
  stopId: string;
  direction: Direction;
}
export type Targets = Record<string, Record<string, PinTarget>>;

interface SavedLines {
  pins: Pins;
  targets: Targets;
}

export interface Account extends SavedLines {
  user: { id: string; name: string } | null;
  revision: string | null;
  sign_in_url: string | null;
  csrf: string;
}

export interface AccountState extends SavedLines {
  pending: boolean;
  review: Pin[];
  user: Account['user'];
  signInUrl: string | null;
  csrf: string;
  /** Why a pin was not kept, until the next one that is. */
  notice: string | null;
}

/** As many in a region as an account can hold (App\Http\Requests\SavePinsRequest). */
export const MOST_PINS = 50;

interface Pin {
  region: string;
  line: string;
}

/** True pins the line alone, false removes it. A stop pins the line in that direction. */
interface Edit extends Pin {
  target: PinTarget | boolean;
}

/** Older devices had no edit log. Freeze just the ambiguous lines on first contact. */
type Legacy = 'unknown' | Pin[];

interface Synced {
  user: string | null;
  changed: boolean;
  /** Older versions only recorded whether anything changed. */
  edits?: Edit[];
  legacy?: Legacy;
}

export type Request = (method: 'GET' | 'PUT', path: string, csrf?: string, body?: unknown) => Promise<unknown>;

async function request(method: 'GET' | 'PUT', path: string, csrf = '', body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);

  return response.status === 204 ? null : response.json();
}

function normalized(pins: Pins, targets: Targets): SavedLines {
  return {
    pins: Object.fromEntries(Object.entries(pins).map(([region, ids]) => [region, [...new Set(ids.map(canonical))]])),
    targets,
  };
}

/** On first sign-in only, merge this device's pins into the account. */
function additions({ pins, targets }: SavedLines): Edit[] {
  return Object.entries(pins).flatMap(([region, lines]) => lines.map((line) => ({ region, line, target: targets[region]?.[line] ?? true })));
}

/** Replay only the lines this device touched. Unrelated changes on other phones survive. */
function apply(saved: SavedLines, edits: Edit[]): SavedLines {
  const pins = { ...saved.pins };
  const targets = { ...saved.targets };
  for (const { region, line, target } of edits) {
    const lines = pins[region] ?? [];
    const stops = { ...targets[region] };
    if (target === false) {
      pins[region] = lines.filter((id) => id !== line);
      delete stops[line];
    } else {
      if (!lines.includes(line)) pins[region] = [...lines, line];
      if (target !== true) stops[line] = { stopId: target.stopId, direction: target.direction };
    }
    targets[region] = stops;
  }

  return { pins, targets };
}

/** Pins live on the device and work signed out. Signed in, they also follow the account. */
export class PinStore {
  private state: AccountState = {
    ...normalized(load<Pins>('pins') ?? {}, load<Targets>('pin-targets') ?? {}),
    user: null, signInUrl: null, csrf: '', notice: null, pending: false, review: [],
  };
  private readonly synced = load<Synced>('pins-synced');
  private owner = this.synced?.user ?? null;
  private edits = this.synced?.edits ?? (this.owner === null || this.synced?.changed ? additions(this.state) : []);
  private legacy: Legacy | undefined = this.synced?.legacy
    ?? (this.owner !== null && this.synced?.changed && !this.synced.edits ? 'unknown' : undefined);
  private listeners = new Set<() => void>();
  private syncing = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 5000;

  constructor(private readonly send: Request = request) {}

  get = (): AccountState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  toggle(region: string, id: string, target?: PinTarget): void {
    const line = canonical(id);
    const mine = this.state.pins[region] ?? [];
    if (!mine.includes(line) && mine.length >= MOST_PINS) {
      this.set({ notice: `You can pin up to ${MOST_PINS} lines. Unpin one to add this.` });

      return;
    }

    this.edit({ region, line, target: mine.includes(line) ? false : target ?? true });
  }

  setTarget(region: string, id: string, target: PinTarget): void {
    const line = canonical(id);
    if (this.state.pins[region]?.includes(line)) this.edit({ region, line, target });
  }

  resolve(region: string, line: string, keep: boolean): void {
    if (!this.state.review.some((pin) => pin.region === region && pin.line === line)) return;
    this.edit({ region, line, target: keep });
  }

  private edit(edit: Edit): void {
    const review = this.state.review.filter(({ region, line }) => region !== edit.region || line !== edit.line);
    if (review.length !== this.state.review.length) this.set({ review });
    this.edits = [...this.edits.filter(({ region, line }) => region !== edit.region || line !== edit.line), edit];
    this.keep(apply(this.state, [edit]), null);
    void this.sync();
  }

  /** Call when the app opens and when the connection returns. */
  async sync(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    clearTimeout(this.retry);

    try {
      const account = (await this.send('GET', '/account')) as Account;
      const session = { user: account.user, signInUrl: account.sign_in_url, csrf: account.csrf, review: [] };
      if (account.user === null) {
        this.set(session);

        return;
      }

      const user = account.user.id;
      if (this.owner === null) {
        this.edits = additions(this.state);
      } else if (user !== this.owner) {
        // The previous owner's offline edits belong to them even if another user signs in.
        save(`pending:${this.owner}`, { edits: this.edits, legacy: this.legacy });
        const pending = load<Edit[] | { edits: Edit[]; legacy?: Legacy }>(`pending:${user}`) ?? [];
        this.edits = Array.isArray(pending) ? pending : pending.edits;
        this.legacy = Array.isArray(pending) ? undefined : pending.legacy;
      }
      this.owner = user;
      const sent = this.edits;
      const remote = normalized(account.pins, account.targets ?? {});
      if (this.legacy) {
        // A missing line could be an offline unpin or another device's addition. Keep the
        // local view and don't write either interpretation until the owner decides.
        const candidates = this.legacy === 'unknown' ? additions(remote).map(({ region, line }) => ({ region, line })) : this.legacy;
        const review = candidates.filter((pin) => remote.pins[pin.region]?.includes(pin.line)
          && !sent.some(({ region, line }) => pin.region === region && pin.line === line));
        if (review.length) {
          this.legacy = review;
          const local = apply(remote, review.map((pin) => ({ ...pin, target: false })));
          this.keep(apply(local, sent), null, { ...session, review });

          return;
        }
        this.legacy = undefined;
      }
      const merged = apply(remote, sent);
      let notice = this.state.notice;
      for (const [region, lines] of Object.entries(merged.pins)) {
        if (lines.length <= MOST_PINS) continue;
        notice = `Your account and this device had more than ${MOST_PINS} pinned lines together, so some from this device were left out.`;
        for (const line of lines.slice(MOST_PINS)) delete merged.targets[region]?.[line];
        merged.pins[region] = lines.slice(0, MOST_PINS);
      }

      // Record the owner before the first PUT, even when that request never arrives.
      this.keep(merged, notice, session);
      if (sent.length === 0) return;
      if (!account.revision) throw new Error('Cannot safely update pins without a revision.');
      await this.send('PUT', '/account/pins', account.csrf, { ...merged, revision: account.revision });
      // A tap made during the PUT has its own Edit, even if it affected the same line.
      this.edits = this.edits.filter((edit) => !sent.includes(edit));
      this.record();
      this.retryDelay = 5000;
    } catch {
      // On a conflict or a network failure, re-read and replay the same edits.
    } finally {
      this.syncing = false;
    }
    if (this.pending && navigator.onLine) {
      this.retry = setTimeout(() => void this.sync(), this.retryDelay);
      this.retryDelay = Math.min(60_000, this.retryDelay * 2);
    }
  }

  private get pending(): boolean {
    return this.edits.length > 0 || this.legacy !== undefined;
  }

  private record(): void {
    this.set({ pending: this.pending });
    save('pins-synced', { user: this.owner, changed: this.pending, edits: this.edits, legacy: this.legacy });
  }

  private keep({ pins, targets }: SavedLines, notice: string | null, session?: Pick<AccountState, 'user' | 'signInUrl' | 'csrf' | 'review'>): void {
    this.record();
    save('pins', pins);
    save('pin-targets', targets);
    this.set({ ...session, pins, targets, notice });
  }

  private set(change: Partial<AccountState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
