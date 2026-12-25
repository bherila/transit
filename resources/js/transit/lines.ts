import type { Line, LineStatus, RegionIndex, StopRow } from './types';

const names: Record<string, string> = {
  LOWL: 'L Owl', NOWL: 'N Owl', KBUS: 'K Bus', FBUS: 'F Bus', LBUS: 'L Bus', NBUS: 'N Bus', TBUS: 'T Bus',
  PH: 'Powell-Hyde', PM: 'Powell-Mason', CA: 'California', KLM: 'Metro Shuttle',
};

const weekday = 'CT:Local Weekday';
const weekend = 'CT:Local Weekend';

// Keep an existing id so older clients still understand newly synced pins.
export const canonical = (id: string): string => id === weekend ? weekday : id;
export const sourceIds = (id: string): string[] => id === weekday ? [weekday, weekend] : [id];

export function lineLabel({ agency, code }: Line): string {
  if (agency === 'CT' && canonical(`CT:${code}`) === weekday) return 'Local';

  return agency === 'SF' ? names[code] ?? code : code;
}

/** Keep the original index in storage. Combine both calendars' stops even when opening offline. */
export function displayIndex(index: RegionIndex): RegionIndex {
  const lines: Line[] = [];
  let local: number | undefined;
  const positions = index.lines.map((line) => {
    if (canonical(`${line.agency}:${line.code}`) === weekday) {
      if (local !== undefined) {
        const first = lines[local];
        if (first) first.headsigns = { ...line.headsigns, ...first.headsigns };

        return local;
      }
      local = lines.length;
      lines.push({ ...line, code: 'Local Weekday', name: 'Local' });
    } else lines.push(line);

    return lines.length - 1;
  });
  if (local === undefined) return index;

  return { ...index, lines, stops: index.stops.map(([id, name, lat, lon, serves]): StopRow =>
    [id, name, lat, lon, [...new Set(serves.map((key) => (positions[key >> 1] ?? (key >> 1)) * 2 + (key & 1)))]] ) };
}

export function lineStatus(lines: Record<string, LineStatus> | undefined, id: string): LineStatus | undefined {
  const a = lines?.[id];
  const b = id === weekday ? lines?.[weekend] : undefined;
  if (!a || !b) return a ?? b;
  const alerts = [...new Map([...a.alerts, ...b.alerts].map((alert) => [JSON.stringify(alert), alert])).values()];

  return { alerts, running: a.running && b.running ? {
    unknown: a.running.unknown === true || b.running.unknown === true,
    trips: a.running.trips + b.running.trips, late: a.running.late + b.running.late, worst: Math.max(a.running.worst, b.running.worst),
  } : a.running ?? b.running };
}
