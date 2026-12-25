import { canonical } from './lines';
import { load, save } from './saved';

export type Pins = Record<string, string[]>;

export interface Account {
  user: { id: string; name: string } | null;
  pins: Pins;
  sign_in_url: string | null;
  csrf: string;
}

export interface AccountState {
  pins: Pins;
  user: Account['user'];
  signInUrl: string | null;
  csrf: string;
  /** Why a pin was not kept, until the next one that is. */
  notice: string | null;
}

/** As many in a region as an account can hold (App\Http\Requests\SavePinsRequest). */
export const MOST_PINS = 50;

/** What has been sent to whose account. `changed` means this device has pins the account lacks. */
interface Synced {
  user: string | null;
  changed: boolean;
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

const union = (a: Pins, b: Pins): Pins => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((region) => [region, [...new Set([...(a[region] ?? []), ...(b[region] ?? [])])]]));

/** Pins live on the device and work signed out. Signed in, they also follow the account. */
export class PinStore {
  private state: AccountState = { pins: load<Pins>('pins') ?? {}, user: null, signInUrl: null, csrf: '', notice: null };
  /** Also in memory: storage can be blocked, and every sync would then look like the first. */
  private synced: Synced = load<Synced>('pins-synced') ?? { user: null, changed: false };
  private listeners = new Set<() => void>();
  private syncing = false;

  constructor(private readonly send: Request = request) {}

  get = (): AccountState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  toggle(region: string, line: string): void {
    const mine = [...new Set((this.state.pins[region] ?? []).map(canonical))];
    if (!mine.includes(line) && mine.length >= MOST_PINS) {
      this.set({ notice: `You can pin up to ${MOST_PINS} lines. Unpin one to add this.` });

      return;
    }

    this.set({ notice: null });
    this.keep({ ...this.state.pins, [region]: mine.includes(line) ? mine.filter((id) => id !== line) : [...mine, line] });
    this.record({ ...this.synced, changed: true });
    void this.sync();
  }

  /** Call when the app opens and when the connection returns. */
  async sync(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;

    try {
      const account = (await this.send('GET', '/account')) as Account;
      this.set({ user: account.user, signInUrl: account.sign_in_url, csrf: account.csrf });
      if (account.user === null) return;

      const { user, changed } = this.synced;
      if (user !== account.user.id) {
        // The first time here for this person: keep what both have.
        const both = union(account.pins, this.state.pins);
        const kept = Object.fromEntries(Object.entries(both).map(([region, lines]) => [region, lines.slice(0, MOST_PINS)]));
        if (Object.values(both).some((lines) => lines.length > MOST_PINS)) this.set({ notice: `Your account and this device had more than ${MOST_PINS} pinned lines together, so some from this device were left out.` });
        this.keep(kept);
      } else if (!changed) {
        this.keep(account.pins);

        return;
      }

      const sent = this.state.pins;
      await this.send('PUT', '/account/pins', account.csrf, { pins: sent });
      // A pin tapped while that was on its way still has to go.
      this.record({ user: account.user.id, changed: this.state.pins !== sent });
    } catch {
      // Still marked as changed, so the next sync sends them.
    } finally {
      this.syncing = false;
    }
    if (this.state.user !== null && this.synced.user === this.state.user.id && this.synced.changed && navigator.onLine) setTimeout(() => void this.sync(), 5_000);
  }

  private record(synced: Synced): void {
    this.synced = synced;
    save('pins-synced', synced);
  }

  private keep(pins: Pins): void {
    save('pins', pins);
    this.set({ pins });
  }

  private set(change: Partial<AccountState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
