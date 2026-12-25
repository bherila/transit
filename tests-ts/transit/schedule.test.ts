import { closestStops, nearbyLines } from '@/transit/nearby';
import type { Schedule } from '@/transit/schedule';
import { scheduled, scheduleText } from '@/transit/schedule';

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
