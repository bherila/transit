import type { Account, Pins, Targets } from '@/transit/account';
import { MOST_PINS, PinStore } from '@/transit/account';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function server(pins: Pins, user: Account['user'] = { id: '1', name: 'Sam' }) {
  const state = { pins, user, targets: {} as Targets, up: true, saves: 0 };

  return { state, send: async (method: string, _path: string, _csrf?: string, body?: unknown): Promise<unknown> => {
    if (!state.up) throw new TypeError('Failed to fetch');
    if (method === 'GET') return { user: state.user, pins: state.pins, targets: state.targets, revision: '1:0', sign_in_url: '/sign-in', csrf: 'token' } satisfies Account;
    state.pins = (body as { pins: Pins }).pins;
    state.targets = (body as { targets: Targets }).targets;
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

const station = { stopId: 'SF:station', direction: 0 } as const;

it('keeps a stop offline, moves it, and removes it with either alias', async () => {
  const { state, send } = server({}, null);
  const store = new PinStore(send);
  store.toggle('bay', 'CT:Local Weekend', { stopId: 'CT:a', direction: 1 });
  await settle();
  const reopened = new PinStore(send);
  expect(reopened.get().targets['bay']?.['CT:Local Weekday']).toEqual({ stopId: 'CT:a', direction: 1 });
  state.user = { id: '1', name: 'Sam' };
  reopened.setTarget('bay', 'CT:Local Weekend', { stopId: 'CT:b', direction: 0 });
  await settle();
  expect(state.targets['bay']?.['CT:Local Weekday']).toEqual({ stopId: 'CT:b', direction: 0 });
  reopened.toggle('bay', 'CT:Local Weekend');
  await settle();
  expect(state.pins['bay']).toEqual([]);
  expect(state.targets['bay']?.['CT:Local Weekday']).toBeUndefined();
});

it('replays only offline edits over another phone’s updated pins and stops', async () => {
  const { state, send } = server({ bay: ['SF:14', 'SF:J', 'SF:1'] });
  const store = new PinStore(send);
  await store.sync();
  state.up = false;
  store.toggle('bay', 'SF:14');
  store.toggle('bay', 'SF:2', station);
  await settle();
  state.pins = { bay: ['SF:14', 'SF:J', 'SF:3'] };
  state.targets = { bay: { 'SF:J': station } };
  state.up = true;
  await new PinStore(send).sync();
  expect(state.pins).toEqual({ bay: ['SF:J', 'SF:3', 'SF:2'] });
  expect(state.targets['bay']).toEqual({ 'SF:J': station, 'SF:2': station });
});

it('never sends offline edits to another account, even after a failed first save', async () => {
  const { state, send } = server({ bay: ['SF:14'] });
  localStorage.setItem('nearby:1:pins', JSON.stringify({ bay: ['SF:J'] }));
  const store = new PinStore(async (method, ...args) => {
    if (method === 'PUT') throw new Error('conflict');

    return send(method, ...args);
  });
  await store.sync();
  state.user = { id: '2', name: 'Taylor' };
  state.pins = { bay: ['SF:3'] };
  const reopened = new PinStore(send);
  await reopened.sync();
  expect(reopened.get().pins).toEqual({ bay: ['SF:3'] });
  expect(state.saves).toBe(0);

  state.user = { id: '1', name: 'Sam' };
  state.pins = { bay: ['SF:2'] };
  await reopened.sync();
  expect(state.pins).toEqual({ bay: ['SF:2', 'SF:J'] });
});

it('retries the first failed upload against the latest revision', async () => {
  jest.useFakeTimers();
  try {
    localStorage.setItem('nearby:1:pins', JSON.stringify({ bay: ['SF:J'] }));
    const { state, send } = server({ bay: ['SF:14'] });
    const revisions: string[] = [];
    const store = new PinStore(async (method, ...args) => {
      if (method === 'PUT') revisions.push((args[2] as { revision: string }).revision);
      if (method === 'PUT' && revisions.length === 1) {
        state.pins = { bay: ['SF:2'] };
        throw new Error('conflict');
      }
      if (method === 'GET' && revisions.length) return { ...await send(method, ...args) as Account, revision: '1:1' };

      return send(method, ...args);
    });
    await store.sync();
    expect(store.get().pending).toBe(true);
    await jest.advanceTimersByTimeAsync(5000);
    expect(store.get().pending).toBe(false);
    expect(revisions).toEqual(['1:0', '1:1']);
    expect(state.pins).toEqual({ bay: ['SF:2', 'SF:J'] });
  } finally {
    jest.useRealTimers();
  }
});

it('keeps a stop changed while the first save was in flight', async () => {
  const { state, send } = server({ bay: ['SF:J'] });
  const store = new PinStore(async (method, ...args) => {
    if (method === 'PUT' && !state.saves) store.setTarget('bay', 'SF:J', { ...station, direction: 1 });

    return send(method, ...args);
  });
  await store.sync();
  store.setTarget('bay', 'SF:J', station);
  await settle();
  await store.sync();
  expect(state.targets['bay']?.['SF:J']?.direction).toBe(1);
});

function olderDevice(lines: string[]): void {
  localStorage.setItem('nearby:1:pins', JSON.stringify({ bay: lines }));
  localStorage.setItem('nearby:1:pins-synced', JSON.stringify({ user: '1', changed: true }));
}

it('asks about older unsent unpins without removing newer lines or their saved stops', async () => {
  olderDevice(['SF:J', 'SF:4']);
  const { state, send } = server({ bay: ['SF:J', 'SF:14', 'SF:2'] });
  state.targets = { bay: { 'SF:2': station } };
  const store = new PinStore(send);
  await store.sync();
  expect(store.get().pins).toEqual({ bay: ['SF:J', 'SF:4'] });
  expect(store.get().review).toEqual([{ region: 'bay', line: 'SF:14' }, { region: 'bay', line: 'SF:2' }]);
  expect(store.get().pending).toBe(true);
  expect(state.saves).toBe(0);

  store.resolve('bay', 'SF:14', false);
  await settle();
  expect(state.saves).toBe(0);
  state.pins['bay']?.push('SF:3');
  const reopened = new PinStore(send);
  await reopened.sync();
  expect(reopened.get().review).toEqual([{ region: 'bay', line: 'SF:2' }]);
  reopened.resolve('bay', 'SF:2', true);
  await settle();
  expect(state.saves).toBe(1);
  expect(state.pins).toEqual({ bay: ['SF:J', 'SF:2', 'SF:3', 'SF:4'] });
  expect(state.targets['bay']).toEqual({ 'SF:2': station });
  expect(reopened.get()).toMatchObject({ pending: false, review: [] });
});

it('remembers a possible last unpin only for its owner across account switches', async () => {
  olderDevice([]);
  const { state, send } = server({ bay: ['SF:14'] });
  const store = new PinStore(send);
  await store.sync();
  expect(store.get().pending).toBe(true);
  state.user = { id: '2', name: 'Taylor' };
  state.pins = { bay: ['SF:3'] };
  await store.sync();
  expect(store.get()).toMatchObject({ pins: { bay: ['SF:3'] }, pending: false, review: [] });
  state.user = { id: '1', name: 'Sam' };
  state.pins = { bay: ['SF:14'] };
  const reopened = new PinStore(send);
  await reopened.sync();
  expect(reopened.get()).toMatchObject({ pins: { bay: [] }, review: [{ region: 'bay', line: 'SF:14' }] });
  expect(state.saves).toBe(0);
  reopened.resolve('bay', 'SF:14', false);
  await settle();
  expect(state.pins).toEqual({ bay: [] });
});
