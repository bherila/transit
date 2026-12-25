import { PinStore } from '@/transit/account';
import { canonical, displayIndex, lineLabel, lineStatus, sourceIds } from '@/transit/lines';
import { closestStops, nearbyLines } from '@/transit/nearby';
import { save } from '@/transit/saved';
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
