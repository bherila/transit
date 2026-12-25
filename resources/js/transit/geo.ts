import type { Position, Region } from './types';

const EARTH_METERS = 6_371_000;
/** Streets are not straight lines, and 80 m a minute is an ordinary walk. */
const DETOUR = 1.3;
const WALK_METERS_PER_MINUTE = 80;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Accurate to well under one percent across a city, and quick enough for every stop in a region. */
export function meters(a: Position, b: Position): number {
  const x = radians(b.lon - a.lon) * Math.cos(radians((a.lat + b.lat) / 2));

  return EARTH_METERS * Math.hypot(x, radians(b.lat - a.lat));
}

export const walkMinutes = (distance: number): number => Math.round((distance * DETOUR) / WALK_METERS_PER_MINUTE);

export function distanceText(distance: number): string {
  // To the nearest 10 ft, or 50 ft further out: no phone knows better than that.
  const exact = distance * 3.28084;
  const step = exact < 100 ? 10 : 50;
  const feet = Math.round(exact / step) * step;

  return feet < 1000 ? `${feet}\u00A0ft` : `${(exact / 5280).toFixed(1)}\u00A0mi`;
}

export function regionAt(regions: Region[], at: Position): Region | null {
  return regions.find(({ bounds: [south, west, north, east] }) => at.lat >= south && at.lat <= north && at.lon >= west && at.lon <= east) ?? null;
}
