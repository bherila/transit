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
}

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
  private state: AccountState = { pins: load<Pins>('pins') ?? {}, user: null, signInUrl: null, csrf: '' };
  private listeners = new Set<() => void>();
  private syncing = false;

  constructor(private readonly send: Request = request) {}

  get = (): AccountState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  toggle(region: string, line: string): void {
    const mine = this.state.pins[region] ?? [];
    this.keep({ ...this.state.pins, [region]: mine.includes(line) ? mine.filter((id) => id !== line) : [...mine, line] });
    save('pins-synced', { ...this.synced(), changed: true });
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

      const { user, changed } = this.synced();
      if (user !== account.user.id) {
        // The first time here for this person: keep what both have.
        this.keep(union(account.pins, this.state.pins));
      } else if (!changed) {
        this.keep(account.pins);

        return;
      }

      const sent = this.state.pins;
      await this.send('PUT', '/account/pins', account.csrf, { pins: sent });
      // A pin tapped while that was on its way still has to go.
      save('pins-synced', { user: account.user.id, changed: this.state.pins !== sent });
    } catch {
      // Still marked as changed, so the next sync sends them.
    } finally {
      this.syncing = false;
    }
    if (this.state.user !== null && this.synced().user === this.state.user.id && this.synced().changed && navigator.onLine) setTimeout(() => void this.sync(), 5_000);
  }

  private synced(): Synced {
    return load<Synced>('pins-synced') ?? { user: null, changed: false };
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
