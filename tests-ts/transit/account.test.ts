import type { Account, Pins } from '@/transit/account';
import { MOST_PINS, PinStore } from '@/transit/account';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function server(pins: Pins, user: Account['user'] = { id: '1', name: 'Sam' }) {
  const state = { pins, user, up: true, saves: 0 };

  return { state, send: async (method: string, _path: string, _csrf?: string, body?: unknown): Promise<unknown> => {
    if (!state.up) throw new TypeError('Failed to fetch');
    if (method === 'GET') return { user: state.user, pins: state.pins, sign_in_url: '/sign-in', csrf: 'token' } satisfies Account;
    state.pins = (body as { pins: Pins }).pins;
    state.saves++;

    return null;
  } };
}

beforeEach(() => localStorage.clear());

describe('pins', () => {
  it('stay on the device when signed out', async () => {
    const { state, send } = server({}, null);
    new PinStore(send).toggle('bay', 'SF:J');
    await settle();
    expect(new PinStore(send).get().pins).toEqual({ bay: ['SF:J'] });
    expect(state.saves).toBe(0);
  });

  it('are combined the first time someone signs in, and never lost', async () => {
    const { state, send } = server({ bay: ['SF:14'] });
    localStorage.setItem('nearby:1:pins', JSON.stringify({ bay: ['SF:J'] }));
    await new PinStore(send).sync();
    expect(state.pins).toEqual({ bay: ['SF:14', 'SF:J'] });
  });

  it('follow what another device did, including unpinning', async () => {
    const { state, send } = server({ bay: ['SF:14', 'SF:J'] });
    const store = new PinStore(send);
    await store.sync();
    state.pins = { bay: ['SF:14'] };
    await store.sync();
    expect(store.get().pins).toEqual({ bay: ['SF:14'] });
  });

  it('changed offline are sent when the connection returns', async () => {
    const { state, send } = server({ bay: ['SF:14'] });
    const store = new PinStore(send);
    await store.sync();
    state.up = false;
    store.toggle('bay', 'SF:14');
    await settle();
    expect(state.pins).toEqual({ bay: ['SF:14'] });

    state.up = true;
    await new PinStore(send).sync();
    expect(state.pins).toEqual({ bay: [] });
  });

  it('can be removed when signed in even if this browser keeps nothing', async () => {
    const blocked = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { state, send } = server({ bay: ['SF:14', 'SF:J'] });
    const store = new PinStore(send);
    await store.sync();
    store.toggle('bay', 'SF:J');
    await settle();
    await store.sync();
    blocked.mockRestore();
    expect(state.pins).toEqual({ bay: ['SF:14'] });
    expect(store.get().pins).toEqual({ bay: ['SF:14'] });
  });

  it('stop at the most an account can hold, and say so', async () => {
    const lines = (from: number): string[] => Array.from({ length: 30 }, (_, n) => `SF:${from + n}`);
    const { state, send } = server({ bay: lines(0) });
    localStorage.setItem('nearby:1:pins', JSON.stringify({ bay: lines(100) }));
    const store = new PinStore(send);
    await store.sync();
    expect(state.pins['bay']).toHaveLength(MOST_PINS);
    expect(state.pins['bay']?.slice(0, 30)).toEqual(lines(0));
    expect(store.get().notice).toContain('left out');

    store.toggle('bay', 'SF:one-more');
    expect(store.get().pins['bay']).toHaveLength(MOST_PINS);
    expect(store.get().notice).toContain('Unpin one');
    store.toggle('bay', 'SF:0');
    expect(store.get().notice).toBeNull();
    await settle();
  });
});
