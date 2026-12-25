import type { Fetcher } from '@/transit/live';
import { LiveTimes } from '@/transit/live';

import { arrival, index, NOW } from './fixtures';

const rail = { now: NOW, next: NOW + 20, updated: { SF: NOW - 20, BA: NOW - 20 }, trips: { BA: [['y1', 'Yellow', 0, 'Antioch', [['p1', NOW + 600], ['end', NOW + 900]]]] } };
const live = { now: NOW, next: NOW + 20, updated: rail.updated, stops: { 'SF:near': [arrival('14', 0, 5)] } };

const answers: Fetcher = async (path) => {
  if (path.endsWith('/index')) return index;
  if (path.endsWith('/rail')) return rail;
  if (path.includes('/live?')) return live;

  return { now: NOW, next: NOW + 20, updated: rail.updated, lines: {} };
};
const settle = async (): Promise<void> => {
  await jest.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  localStorage.clear();
  jest.useFakeTimers({ now: NOW * 1000 });
});
afterEach(() => jest.useRealTimers());

describe('live times', () => {
  it('opens with the saved times when there is no connection, then updates when it returns', async () => {
    const first = new LiveTimes('test', answers);
    first.watch(['SF:near'], []);
    const stopFirst = first.start();
    await settle();
    stopFirst();

    let connected = false;
    const second = new LiveTimes('test', async (path) => {
      if (!connected) throw new TypeError('Failed to fetch');

      return path.includes('/live?') ? { ...live, stops: { 'SF:near': [arrival('14', 0, 7)] } } : answers(path);
    });
    second.watch(['SF:near'], []);
    const stop = second.start();
    await settle();

    expect(second.get()).toMatchObject({ online: false, index: { region: 'test' }, updated: rail.updated });
    expect(second.get().arrivals['SF:near']?.[0]?.[3]).toBe(NOW + 300);
    expect(second.get().arrivals['BA:p1']).toHaveLength(1);

    connected = true;
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(second.get().online).toBe(true);
    expect(second.get().arrivals['SF:near']?.[0]?.[3]).toBe(NOW + 420);
    stop();
  });

  it('keeps a stale stop response stale even when a newer rail response arrives', async () => {
    const older = { ...live, updated: { SF: NOW - 600, BA: null } };
    const times = new LiveTimes('test', async (path) => path.includes('/live?') ? older : answers(path));
    times.watch(['SF:near'], []);
    const stop = times.start();
    await settle();
    stop();

    for (const read of [times, new LiveTimes('test')]) {
      expect(read.get().updated).toEqual({ SF: NOW - 600, BA: NOW - 20 });
    }
  });

  it('keeps trying on its own, because phones often do not say they are back online', async () => {
    let calls = 0;
    const times = new LiveTimes('test', async (path) => {
      calls++;
      if (calls <= 2) throw new TypeError('Failed to fetch');

      return answers(path);
    });
    const stop = times.start();
    await settle();
    expect(times.get().online).toBe(false);

    await jest.advanceTimersByTimeAsync(8_000);
    expect(times.get().online).toBe(true);
    stop();
  });

  it('keeps the last good times when only part of a refresh succeeds', async () => {
    let broken = false;
    const times = new LiveTimes('test', async (path) => {
      if (broken && path.includes('/live?')) throw new Error('The server answered 500.');

      return answers(path);
    });
    times.watch(['SF:near'], []);
    const stop = times.start();
    await settle();
    broken = true;
    await jest.advanceTimersByTimeAsync(30_000);
    expect(times.get().online).toBe(false);
    expect(times.get().arrivals['SF:near']).toHaveLength(1);
    stop();
  });

  it('asks again just after the server has something new', async () => {
    let calls = 0;
    const times = new LiveTimes('test', async (path) => {
      if (path.endsWith('/rail')) calls++;

      return answers(path);
    });
    const stop = times.start();
    await settle();
    await jest.advanceTimersByTimeAsync(23_000);
    expect(calls).toBe(1);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(calls).toBe(2);
    stop();
  });

  it('opens when what is saved cannot be read', () => {
    localStorage.setItem('nearby:1:rail:test', '{"trips":');
    expect(new LiveTimes('test', answers).get().arrivals).toEqual({});
  });
});
