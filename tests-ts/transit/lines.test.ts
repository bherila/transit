import { PinStore } from '@/transit/account';
import { canonical, displayIndex, lineLabel, lineStatus, sourceIds } from '@/transit/lines';
import { closestStops, nearbyLines, stopsToAsk } from '@/transit/nearby';
import { save } from '@/transit/saved';
import type { Schedule } from '@/transit/schedule';
import type { Line } from '@/transit/types';

import { arrival, at, index, NOW } from './fixtures';

const line = (code: string, agency = 'CT'): Line => ({ agency, code, name: code, mode: 2, color: '000000', text: 'FFFFFF', headsigns: { 0: 'North' } });

it('keeps both calendars, shared platforms and subsequent lines aligned offline', () => {
  const combined = displayIndex({ ...index, lines: [line('Local Weekday'), line('Local Weekend'), line('Express')],
    stops: [['CT:a', 'A', 0, 0, [0, 2, 5]], ['CT:b', 'B', 0.001, 0, [3]]] });
  expect(combined.stops.map((stop) => stop[4])).toEqual([[0, 3], [1]]);
  const [local] = nearbyLines(combined, closestStops(combined, at), { 'CT:a': [arrival('Local Weekend', 0, 5)] }, NOW);
  expect(local?.legs[0]?.times).toHaveLength(1);
  expect(local?.id).toBe(canonical('CT:Local Weekend'));
  expect(sourceIds(local?.id ?? '')).toEqual(['CT:Local Weekday', 'CT:Local Weekend']);
  const status = { running: { trips: 1, late: 0, worst: 0 }, alerts: [] };
  expect(lineStatus({ 'CT:Local Weekend': status }, 'CT:Local Weekday')).toEqual(status);
});

it('can unpin both old ids together', () => {
  save('pins', { test: ['CT:Local Weekend', 'CT:Local Weekday'] });
  const store = new PinStore(async () => ({ user: null }));
  store.toggle('test', 'CT:Local Weekday');
  expect(store.get().pins).toEqual({ test: [] });
  localStorage.clear();
});

it('labels only the intended agency', () => {
  expect(['PH', 'KBUS', 'LOWL'].map((code) => lineLabel(line(code, 'SF')))).toEqual(['Powell-Hyde', 'K Bus', 'L Owl']);
  expect(lineLabel(line('PH'))).toBe('PH');
});

it('keeps unknown delays when both calendars have vehicles', () => {
  const running = { trips: 1, late: 0, worst: 0 };
  const combined = lineStatus({
    'CT:Local Weekday': { running, alerts: [] },
    'CT:Local Weekend': { running: { ...running, unknown: true }, alerts: [] },
  }, 'CT:Local Weekday');
  expect(combined?.running).toMatchObject({ trips: 2, unknown: true });
});

it('keeps the two closest stops per calendar before choosing a combined Local leg', () => {
  const combined = displayIndex({ ...index, lines: [line('Local Weekday'), line('Local Weekend')],
    stops: [
      ['CT:a', 'A', 0.001, 0, [0]],
      ['CT:b', 'B', 0.002, 0, [0]],
      ['CT:c', 'C', 0.003, 0, [2]],
      ['CT:d', 'D', 0.004, 0, [0, 2]],
      ['CT:e', 'E', 0.005, 0, [2]],
    ] });
  const closest = closestStops(combined, at);
  expect(stopsToAsk(closest)).toEqual(['CT:a', 'CT:b', 'CT:c', 'CT:d']);
  const live = { 'CT:c': [arrival('Local Weekend', 0, 20)] };
  const [local] = nearbyLines(combined, closest, live, NOW);
  expect(local?.legs).toHaveLength(1);
  expect(local?.legs[0]).toMatchObject({ stopId: 'CT:c', times: [{ trip: 't20' }] });

  const followed = closestStops(combined, { lat: -1, lon: 0 }, new Set(['CT:Local Weekday']));
  const scheduled: Schedule = { days: { weekend: [NOW] }, stops: { 'CT:c': [['CT:Local Weekend', 0, 'weekend', [600]]] } };
  expect(nearbyLines(combined, followed, {}, NOW, scheduled)[0]?.legs[0]).toMatchObject({ stopId: 'CT:c', scheduled: { next: NOW + 600 } });
});
