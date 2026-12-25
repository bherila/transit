import { meters, walkMinutes } from './geo';
import type { Arrival, Direction, Line, Position, RegionIndex, TripRow } from './types';

/** Arrivals by "<agency>:<stop>", in time order. */
export type Arrivals = Record<string, Arrival[]>;

export interface Leg {
  direction: Direction;
  headsign: string;
  stopId: string;
  stopName: string;
  distance: number;
  walk: number;
  times: { time: number; trip: string; headsign: string }[];
  /** The first arrival the person can still walk to, as a position in `times`. */
  lead: number;
}

export interface NearbyLine {
  id: string;
  line: Line;
  distance: number;
  walk: number;
  legs: Leg[];
}

const BUS = 3;
/** People walk further to a train. */
const BUS_METERS = 800;
const RAIL_METERS = 2400;
/** The closest stop may be one where a line only ends, so its next closest is asked for too. */
const CHOICES = 2;
export const MOST_STOPS = 80;
/** Later than this is tonight's owl bus, not something nearby to wait for. */
const AHEAD_SECONDS = 90 * 60;

export const lineId = (line: Line): string => `${line.agency}:${line.code}`;

interface Choice {
  stopId: string;
  stopName: string;
  distance: number;
}

/** The closest stops for each line and direction, keyed as in StopRow, closest line first. */
export function closestStops(index: RegionIndex, at: Position, only?: ReadonlySet<string>): [key: number, choices: Choice[]][] {
  const found = new Map<number, Choice[]>();

  for (const [stopId, stopName, lat, lon, serves] of index.stops) {
    const distance = meters(at, { lat, lon });
    if (only === undefined && distance > RAIL_METERS) continue;

    for (const key of serves) {
      const line = index.lines[key >> 1];
      if (line === undefined) continue;
      if (only !== undefined ? !only.has(lineId(line)) : line.mode === BUS && distance > BUS_METERS) continue;

      const choices = found.get(key) ?? [];
      choices.push({ stopId, stopName, distance });
      choices.sort((a, b) => a.distance - b.distance);
      found.set(key, choices.slice(0, CHOICES));
    }
  }

  return [...found].sort(([, a], [, b]) => (a[0]?.distance ?? 0) - (b[0]?.distance ?? 0));
}

/** The stops to ask the server about, closest lines first. */
export function stopsToAsk(closest: [number, Choice[]][]): string[] {
  return [...new Set(closest.flatMap(([, choices]) => choices.map((choice) => choice.stopId)))].slice(0, MOST_STOPS);
}

/** The lines near a place that have something coming, closest first. */
export function nearbyLines(index: RegionIndex, closest: [number, Choice[]][], arrivals: Arrivals, now: number): NearbyLine[] {
  const lines = new Map<string, NearbyLine>();

  for (const [key, choices] of closest) {
    const line = index.lines[key >> 1];
    if (line === undefined) continue;
    const direction = (key & 1) as Direction;

    for (const choice of choices) {
      const times = (arrivals[choice.stopId] ?? [])
        .filter(([code, way, , time]) => code === line.code && way === direction && time >= now - 15 && time <= now + AHEAD_SECONDS)
        .map(([, , headsign, time, trip]) => ({ time, trip, headsign }));
      if (times.length === 0) continue;

      const walk = walkMinutes(choice.distance);
      const reachable = times.findIndex(({ time }) => minutesUntil(time, now) >= walk - 1);
      const lead = Math.max(0, reachable);
      const leg: Leg = { ...choice, direction, walk, times, lead, headsign: times[lead]?.headsign ?? line.headsigns[direction] ?? line.name };

      const id = lineId(line);
      const entry = lines.get(id) ?? { id, line, distance: choice.distance, walk, legs: [] };
      entry.legs.push(leg);
      if (choice.distance < entry.distance) {
        entry.distance = choice.distance;
        entry.walk = walk;
      }
      lines.set(id, entry);
      break;
    }
  }

  return [...lines.values()].sort((a, b) => a.distance - b.distance);
}

export const minutesUntil = (time: number, now: number): number => Math.max(0, Math.floor((time - now) / 60));

const BANDS: [label: string, upTo: number][] = [['Right here', 3], ['A short walk', 9], ['A longer walk', Infinity]];

export function byWalk(lines: NearbyLine[]): { label: string; lines: NearbyLine[] }[] {
  let from = -1;

  return BANDS.map(([label, upTo]) => {
    const group = { label, lines: lines.filter(({ walk }) => walk > from && walk <= upTo) };
    from = upTo;

    return group;
  }).filter((group) => group.lines.length > 0);
}

/** Arrivals at every station, from the copy of all trains kept for offline use. */
export function railArrivals(trips: Record<string, TripRow[]>): Arrivals {
  const arrivals: Arrivals = {};

  for (const [agency, rows] of Object.entries(trips)) {
    for (const [trip, line, direction, headsign, stops, ends = true] of rows) {
      // Nobody boards where it ends. When the feed has only part of the trip, the last one listed is not that.
      for (const [stop, time] of ends ? stops.slice(0, -1) : stops) {
        (arrivals[`${agency}:${stop}`] ??= []).push([line, direction, headsign, time, trip]);
      }
    }
  }

  for (const list of Object.values(arrivals)) list.sort((a, b) => a[3] - b[3]);

  return arrivals;
}

export interface Station extends Position {
  name: string;
  /** Agency keys, in the region's order. */
  agencies: string[];
}

/** Places to choose by name when there is no location, as in a tunnel: one per station name. */
export function stations(index: RegionIndex): Station[] {
  const found = new Map<string, Station>();

  for (const [id, name, lat, lon, serves] of index.stops) {
    if (!serves.some((key) => (index.lines[key >> 1]?.mode ?? BUS) !== BUS)) continue;
    const agency = id.slice(0, id.indexOf(':'));
    const label = name.replace(/ (Northbound|Southbound|Inbound|Outbound)$/i, '');
    const station = found.get(`${agency}:${label}`);
    if (station === undefined) found.set(`${agency}:${label}`, { name: label, lat, lon, agencies: [agency] });
  }

  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}
