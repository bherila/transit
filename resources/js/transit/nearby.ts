import type { PinTarget } from './account';
import { meters, walkMinutes } from './geo';
import type { DisplayIndex } from './lines';
import { canonical } from './lines';
import type { Departures, Schedule } from './schedule';
import { scheduled } from './schedule';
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
  /** Empty when nothing is coming. */
  times: { time: number; trip: string; headsign: string }[];
  /** The first arrival the person can still walk to, as a position in `times`. */
  lead: number;
  scheduled?: Departures;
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
/** Legs whose stops are about as far as each other, so crossing the street does not switch direction. */
const SAME_METERS = 60;

export const lineId = (line: Line): string => `${line.agency}:${line.code}`;

interface Choice {
  stopId: string;
  stopName: string;
  distance: number;
}

/** The closest stops for each line and direction, keyed as in StopRow, closest line first. */
export function closestStops(index: DisplayIndex, at: Position, only?: ReadonlySet<string>): [key: number, choices: Choice[]][] {
  const found = new Map<number, Choice[]>();

  const { sources } = index;
  for (const [stopId, stopName, lat, lon, serves] of sources?.stops ?? index.stops) {
    const distance = meters(at, { lat, lon });
    if (only === undefined && distance > RAIL_METERS) continue;

    for (const key of serves) {
      const line = index.lines[(sources?.displayKey(key) ?? key) >> 1];
      if (line === undefined) continue;
      if (only !== undefined ? !only.has(lineId(line)) : line.mode === BUS && distance > BUS_METERS) continue;

      const choices = found.get(key) ?? [];
      choices.push({ stopId, stopName, distance });
      choices.sort((a, b) => a.distance - b.distance);
      found.set(key, choices.slice(0, CHOICES));
    }
  }

  const combined = new Map<number, Choice[]>();
  if (sources) {
    for (const [key, choices] of found) {
      const display = sources.displayKey(key);
      const previous = combined.get(display);
      if (!previous) {
        combined.set(display, choices);
        continue;
      }
      const unique = new Map([...previous, ...choices].map((choice) => [choice.stopId, choice]));
      combined.set(display, [...unique.values()].sort((a, b) => a.distance - b.distance));
    }
  }

  return [...(sources ? combined : found)].sort(([, a], [, b]) => (a[0]?.distance ?? 0) - (b[0]?.distance ?? 0));
}

/** The stops to ask the server about, closest lines first. */
export function stopsToAsk(closest: [number, Choice[]][], priority: string[] = []): string[] {
  return [...new Set([...priority, ...closest.flatMap(([, choices]) => choices.map((choice) => choice.stopId))])].slice(0, MOST_STOPS);
}

/** Resolve exact saved platforms against the current timetable, without a distance cutoff. */
export function pinnedStops(index: RegionIndex, at: Position, targets: Record<string, PinTarget>): [number, Choice[]][] {
  const wanted = new Set(Object.values(targets).map(({ stopId }) => stopId));
  const result: [number, Choice[]][] = [];
  for (const [stopId, stopName, lat, lon, serves] of index.stops) {
    if (!wanted.has(stopId)) continue;
    for (const key of serves) {
      const line = index.lines[key >> 1];
      if (!line) continue;
      const target = targets[lineId(line)];
      if (target?.stopId === stopId && target.direction === (key & 1)) {
        result.push([key, [{ stopId, stopName, distance: meters(at, { lat, lon }) }]]);
      }
    }
  }

  return result;
}

/** The lines near a place, closest first, with whatever is coming. */
export function nearbyLines(index: RegionIndex, closest: [number, Choice[]][], arrivals: Arrivals, now: number, schedule: Schedule | null = null): NearbyLine[] {
  const lines = new Map<string, NearbyLine>();

  for (const [key, choices] of closest) {
    const line = index.lines[key >> 1];
    if (line === undefined) continue;
    const direction = (key & 1) as Direction;

    const options = choices.map((choice) => ({
      choice,
      times: (arrivals[choice.stopId] ?? [])
        .filter(([code, way, , time]) => way === direction && (code === line.code || canonical(`${line.agency}:${code}`) === lineId(line)) && time >= now - 15)
        .map(([, , headsign, time, trip]) => ({ time, trip, headsign })),
    }));
    const id = lineId(line);
    const live = options.find(({ times }) => times.length > 0);
    const departures = (choice: Choice) => scheduled(schedule, id, direction, choice.stopId, now);
    const option = live ?? options.find(({ choice }) => departures(choice)?.next !== undefined) ?? options.find(({ choice }) => departures(choice)) ?? options[0];
    if (option !== undefined) {
      const { choice, times } = option;
      const walk = walkMinutes(choice.distance);
      const reachable = times.findIndex(({ time }) => minutesUntil(time, now) >= walk - 1);
      const lead = Math.max(0, reachable);
      const leg: Leg = { ...choice, direction, walk, times, lead, headsign: times[lead]?.headsign ?? line.headsigns[direction] ?? line.name };

      const timetable = live ? undefined : departures(choice);
      if (timetable) leg.scheduled = timetable;
      const entry = lines.get(id) ?? { id, line, distance: choice.distance, walk, legs: [] };
      entry.legs.push(leg);
      if (choice.distance < entry.distance) {
        entry.distance = choice.distance;
        entry.walk = walk;
      }
      lines.set(id, entry);
    }
  }

  return [...lines.values()].sort((a, b) => a.distance - b.distance);
}

/** Prefer predictions, then upcoming scheduled service. A past departure alone is quiet. */
const service = (leg: Leg): number => leg.times.length > 0 ? 2 : leg.scheduled?.next !== undefined ? 1 : 0;
const coming = ({ legs }: NearbyLine): boolean => legs.some((leg) => service(leg) > 0);

/** A line with nothing coming is worth a place in the list only when its stop is close. */
export const worthListing = (line: NearbyLine): boolean => line.distance <= BUS_METERS || coming(line);

/** The direction to show for a line: the one chosen before, else one with something coming, else the closer. */
export function legToShow({ legs }: NearbyLine, chosen: Direction | undefined): Leg | undefined {
  return legs.find(({ direction }) => direction === chosen) ?? [...legs].sort((a, b) =>
    service(b) - service(a) || Math.round(a.distance / SAME_METERS) - Math.round(b.distance / SAME_METERS) || a.direction - b.direction)[0];
}

export const minutesUntil = (time: number, now: number): number => Math.max(0, Math.floor((time - now) / 60));

const BANDS: [label: string, upTo: number][] = [['Right here', 3], ['A short walk', 9], ['A longer walk', Infinity]];

/** In bands by walking time. In each, lines with nothing coming go last. */
export function byWalk(lines: NearbyLine[]): { label: string; lines: NearbyLine[] }[] {
  let from = -1;

  return BANDS.map(([label, upTo]) => {
    const near = lines.filter(({ walk }) => walk > from && walk <= upTo);
    const group = { label, lines: [...near.filter(coming), ...near.filter((line) => !coming(line))] };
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
