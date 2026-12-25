/** What the server sends (App\Http\Controllers\Api\TransitController, App\Transit\RegionIndex). */

export type Direction = 0 | 1;

export interface Line {
  agency: string;
  code: string;
  name: string;
  color: string;
  text: string;
  /** GTFS route type: 3 is a bus. */
  mode: number;
  headsigns: Partial<Record<Direction, string>>;
}

/** id, name, latitude, longitude, and what it serves: a line's position in `lines` × 2 + direction. */
export type StopRow = [id: string, name: string, lat: number, lon: number, serves: number[]];

export interface RegionIndex {
  region: string;
  name: string;
  timezone: string;
  credit: { text: string; url: string };
  agencies: Record<string, string>;
  lines: Line[];
  stops: StopRow[];
}

export type Arrival = [line: string, direction: Direction, headsign: string, time: number, trip: string];
export type TripRow = [trip: string, line: string, direction: Direction, headsign: string, stops: [stop: string, time: number][], ends?: boolean];

export interface Answer {
  now: number;
  /** When the server next reads a feed. */
  next: number;
  /** When each agency made its data, or null when there is nothing recent. */
  updated: Record<string, number | null>;
  /** How many seconds old each agency's data can get before it may no longer be right. */
  stale?: Record<string, number>;
}

export interface LiveAnswer extends Answer {
  stops: Record<string, Arrival[]>;
}

export interface RailAnswer extends Answer {
  trips: Record<string, TripRow[]>;
}

export interface TripAnswer extends Answer {
  trip: { trip: string; line: string; direction: Direction; headsign: string; stops: [string, number][] };
}

export interface LineAlert {
  severe: boolean;
  title: string;
  text: string;
  url: string;
  at_stops: boolean;
}

export interface LineStatus {
  running: { trips: number; late: number; worst: number; unknown?: boolean } | null;
  alerts: LineAlert[];
}

export interface StatusAnswer extends Answer {
  lines: Record<string, LineStatus>;
}

export interface Region {
  key: string;
  name: string;
  /** South, west, north, east. */
  bounds: [number, number, number, number];
  agencies: string[];
}

export interface Position {
  lat: number;
  lon: number;
}
