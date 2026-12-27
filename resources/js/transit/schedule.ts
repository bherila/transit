import { useEffect, useState } from 'react';

import { clock } from './clock';
import { canonical } from './lines';
import { fetchJson } from './live';
import { load, save } from './saved';
import type { Direction } from './types';

export interface Schedule {
  days: Record<string, number[]>;
  stops: Record<string, [line: string, direction: Direction, service: string, offsets: number[]][]>;
}

/** Independent of live polling. A failed timetable request must never hide a prediction. */
export function useSchedule(region: string, stops: string[], online: boolean, now: number): Schedule | null {
  const key = `schedule:${region}`;
  const [schedule, setSchedule] = useState(() => load<Schedule>(key));
  const query = stops.map(encodeURIComponent).join(',');
  const hour = Math.floor(now / 3600);
  useEffect(() => {
    if (!online || !query) return;
    let active = true;
    let delay = 5000;
    let controller: AbortController | undefined;
    const refresh = (): void => {
      controller = new AbortController();
      void fetchJson(`/api/regions/${region}/schedule?stops=${query}`, controller).then((result) => {
        if (!active) return;
        setSchedule(result as Schedule);
        save(key, result);
      }, () => {
        if (!active) return;
        timer = setTimeout(refresh, delay);
        delay = Math.min(60_000, delay * 2);
      });
    };
    let timer = setTimeout(refresh, 300);

    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [key, region, query, online, hour]);

  return schedule;
}

export interface Departures {
  previous?: number;
  next?: number;
}

/** Sorted offsets are shared by all days with the same service, including overnight trips. */
export function scheduled(schedule: Schedule | null, id: string, direction: Direction, stop: string, now: number): Departures | undefined {
  let previous = -Infinity;
  let next = Infinity;
  for (const [line, way, service, offsets] of schedule?.stops[stop] ?? []) {
    if (canonical(line) !== id || way !== direction) continue;
    for (const start of schedule?.days[service] ?? []) {
      let lo = 0;
      let hi = offsets.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (start + (offsets[mid] ?? 0) < now) lo = mid + 1;
        else hi = mid;
      }
      previous = Math.max(previous, start + (offsets[lo - 1] ?? -Infinity));
      next = Math.min(next, start + (offsets[lo] ?? Infinity));
    }
  }
  if (!Number.isFinite(previous) && !Number.isFinite(next)) return undefined;

  return { ...(Number.isFinite(previous) && { previous }), ...(Number.isFinite(next) && { next }) };
}

export function scheduleText(times: Departures | undefined, now: number, timezone: string): string {
  if (!times) return 'No live times';
  const day = new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short', day: 'numeric' });
  const today = day.format(now * 1000);
  const when = (time: number): string => {
    const date = day.format(time * 1000);

    return (date === today ? '' : date + ' ') + clock(time, timezone);
  };
  const parts = [];
  if (times.previous !== undefined) parts.push(`last ${when(times.previous)}`);
  if (times.next !== undefined) parts.push(`next ${when(times.next)}`);

  return 'Scheduled: ' + parts.join(', ');
}
