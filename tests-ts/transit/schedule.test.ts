import { act, renderHook } from '@testing-library/react';

import { byWalk, closestStops, legToShow, nearbyLines, worthListing } from '@/transit/nearby';
import { load } from '@/transit/saved';
import type { Schedule } from '@/transit/schedule';
import { scheduled, scheduleText, useSchedule } from '@/transit/schedule';

import { arrival, at, index, NOW } from './fixtures';

const schedule: Schedule = {
  days: { regular: [NOW - 90000], special: [NOW - 3600] },
  stops: { 'SF:next': [['SF:14', 0, 'regular', [86000, 89940]], ['SF:14', 0, 'special', [3900, 4200]]] },
};

it('finds departures either side of now across service days in the region timezone', () => {
  const times = scheduled(schedule, 'SF:14', 0, 'SF:next', NOW);
  expect(times).toEqual({ previous: NOW - 60, next: NOW + 300 });
  expect(scheduleText(times, NOW, 'America/Los_Angeles')).toContain('Scheduled: last');
  expect(scheduleText(times, NOW, 'America/Los_Angeles')).not.toEqual(scheduleText(times, NOW, 'Asia/Tokyo'));
  expect(scheduled(schedule, 'SF:14', 0, 'SF:next', NOW + 301)?.next).toBe(NOW + 600);
  expect(scheduled(schedule, 'SF:14', 1, 'SF:next', NOW)).toBeUndefined();
});

it('skips a terminal when quiet but always prefers live predictions', () => {
  const closest = closestStops(index, at);
  expect(nearbyLines(index, closest, {}, NOW, schedule)[0]?.legs[0]).toMatchObject({ stopId: 'SF:next', scheduled: { next: NOW + 300 } });
  const live = nearbyLines(index, closest, { 'SF:near': [arrival('14', 0, 4)] }, NOW, schedule)[0]?.legs[0];
  expect(live?.stopId).toBe('SF:near');
  expect(live?.scheduled).toBeUndefined();
});

it('lists a distant train and selects the direction with a future departure, preferring live data', () => {
  const timetable: Schedule = { days: { day: [NOW] }, stops: { 'BA:p2': [['BA:Yellow', 1, 'day', [600]]] } };
  const closest = closestStops(index, at);
  const lines = nearbyLines(index, closest, {}, NOW, timetable);
  const train = lines.find(({ id }) => id === 'BA:Yellow')!;
  expect(train.distance).toBeGreaterThan(800);
  expect(worthListing(train)).toBe(true);
  expect(legToShow(train, undefined)?.stopId).toBe('BA:p2');
  expect(legToShow(train, 0)?.stopId).toBe('BA:p1');
  expect(byWalk(lines).at(-1)?.lines[0]?.id).toBe('BA:Yellow');
  const live = nearbyLines(index, closest, { 'BA:p1': [arrival('Yellow', 0, 30)] }, NOW, timetable);
  expect(legToShow(live.find(({ id }) => id === train.id)!, undefined)?.stopId).toBe('BA:p1');
  expect(nearbyLines(index, closest, {}, NOW + 601, timetable).filter(worthListing).map(({ id }) => id)).toEqual(['SF:14']);
});

describe('timetable polling', () => {
  const original = globalThis.fetch;
  const tick = async (ms: number): Promise<void> => {
    await act(async () => { await jest.advanceTimersByTimeAsync(ms); });
  };

  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers();
  });
  afterEach(() => {
    globalThis.fetch = original;
    jest.useRealTimers();
  });

  it('retries failures at bounded intervals while the live service stays online', async () => {
    const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockRejectedValue(new Error('timeout'));
    globalThis.fetch = request;
    const { result } = renderHook(() => useSchedule('test', ['SF:next'], true, NOW));
    await tick(300);
    expect(request).toHaveBeenCalledTimes(1);
    for (const [n, delay] of [5000, 10000, 20000, 40000, 60000, 60000].entries()) {
      await tick(delay - 1);
      expect(request).toHaveBeenCalledTimes(n + 1);
      if (n === 5) request.mockResolvedValue({ ok: true, json: async () => schedule } as Response);
      await tick(1);
      expect(request).toHaveBeenCalledTimes(n + 2);
    }
    expect(result.current).toEqual(schedule);
    expect(load('schedule:test')).toEqual(schedule);
    await tick(90_000);
    expect(request).toHaveBeenCalledTimes(7);
  });

  it('times out a stalled request and aborts its retry when the device goes offline', async () => {
    const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>((_path, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
    globalThis.fetch = request;
    const { rerender } = renderHook((online) => useSchedule('test', ['SF:near'], online, NOW), { initialProps: true });
    await tick(300 + 12_000);
    expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await tick(5000);
    expect(request).toHaveBeenCalledTimes(2);
    rerender(false);
    expect(request.mock.calls[1]?.[1]?.signal?.aborted).toBe(true);
    await tick(60_000);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('aborts old requests and cancels pending retries on stop changes, offline and unmount', async () => {
    const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockRejectedValue(new Error('timeout'));
    let finish!: (value: Response) => void;
    request.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    globalThis.fetch = request;
    const { rerender, result, unmount } = renderHook(({ stop, online }) => useSchedule('test', [stop], online, NOW), {
      initialProps: { stop: 'SF:next', online: true },
    });
    await tick(300);
    rerender({ stop: 'SF:near', online: true });
    expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    finish({ ok: true, json: async () => schedule } as Response);
    await tick(300);
    expect(result.current).toBeNull();
    expect(load('schedule:test')).toBeNull();
    expect(request.mock.calls[1]?.[0]).toContain('SF%3Anear');
    rerender({ stop: 'SF:near', online: false });
    await tick(60_000);
    expect(request).toHaveBeenCalledTimes(2);
    rerender({ stop: 'SF:near', online: true });
    await tick(300);
    expect(request).toHaveBeenCalledTimes(3);
    unmount();
    await tick(60_000);
    expect(request).toHaveBeenCalledTimes(3);
  });
});
