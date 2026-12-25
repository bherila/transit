import { distanceText, meters, regionAt, walkMinutes } from '@/transit/geo';
import type { NearbyLine } from '@/transit/nearby';
import { byWalk, closestStops, legToShow, nearbyLines, pinnedStops, railArrivals, stations, stopsToAsk, worthListing } from '@/transit/nearby';

import { arrival, at, index, NOW } from './fixtures';

const near = (arrivals: Parameters<typeof nearbyLines>[2]) => nearbyLines(index, closestStops(index, at), arrivals, NOW);

describe('distance', () => {
  it('matches a known distance and reads the way people say it', () => {
    // 24th St Mission to 16th St Mission BART: 1.43 km.
    expect(meters({ lat: 37.7523, lon: -122.4184 }, { lat: 37.7651, lon: -122.4197 })).toBeCloseTo(1428, -1);
    expect(distanceText(25)).toBe('80\u00A0ft');
    expect(distanceText(805)).toBe('0.5\u00A0mi');
    expect(walkMinutes(805)).toBe(13);
  });

  it('finds the region a place is in, or none', () => {
    const bay = { key: 'bay', name: 'Bay', agencies: [], bounds: [36.9, -123.1, 38.6, -121.2] as [number, number, number, number] };
    expect(regionAt([bay], { lat: 37.75, lon: -122.42 })).toBe(bay);
    expect(regionAt([bay], { lat: 47.6, lon: -122.3 })).toBeNull();
  });
});

describe('nearby lines', () => {
  it('sorts by distance, and looks further for trains than for buses', () => {
    expect(stopsToAsk(closestStops(index, at))).toEqual(['SF:near', 'SF:next', 'SF:tram', 'BA:p1', 'BA:p2']);

    const lines = near({ 'BA:p1': [arrival('Yellow', 0, 40)], 'SF:tram': [arrival('J', 0, 20)], 'SF:near': [arrival('14', 0, 5)] });
    expect(lines.map(({ id }) => id)).toEqual(['SF:14', 'SF:J', 'BA:Yellow']);
  });

  it('uses the next closest stop when nothing leaves from the closest', () => {
    const [bus] = near({ 'SF:near': [], 'SF:next': [arrival('14', 0, 6)] });
    expect(bus?.legs[0]?.stopName).toBe('Next');
  });

  it('leads with the first one you can walk to', () => {
    const tram = near({ 'SF:tram': [arrival('J', 0, 3), arrival('J', 0, 11), arrival('J', 0, 25)] }).find(({ id }) => id === 'SF:J');
    expect(tram?.legs[0]).toMatchObject({ walk: 16, lead: 2 });
  });

  it('drops arrivals that have gone, so a saved list moves on by itself', () => {
    const saved = { 'SF:near': [arrival('14', 0, 2), arrival('14', 0, 9)] };
    const later = nearbyLines(index, closestStops(index, at), saved, NOW + 300);
    expect(later[0]?.legs[0]?.times.map(({ trip }) => trip)).toEqual(['t9']);
    expect(nearbyLines(index, closestStops(index, at), saved, NOW + 900)[0]?.legs[0]?.times).toEqual([]);
  });

  it('keeps a line with nothing coming, at its closest stop, after the ones with something', () => {
    const lines = near({ 'SF:next': [arrival('14', 1, 5)] });
    expect(lines.map(({ id }) => id)).toEqual(['SF:14', 'SF:J', 'BA:Yellow']);
    expect(lines[0]?.legs.find(({ direction }) => direction === 0)).toMatchObject({ stopName: 'Near', headsign: 'Out', times: [] });

    // The tram is over half a mile away.
    expect(lines.filter(worthListing).map(({ id }) => id)).toEqual(['SF:14']);

    const [quiet, busy] = [lines[1], lines[2]].map((line) => ({ ...line, walk: 0 })) as [NearbyLine, NearbyLine];
    const coming = { ...busy, legs: busy.legs.map((leg) => ({ ...leg, times: [{ time: NOW, trip: 't', headsign: 'Out' }] })) };
    expect(byWalk([quiet, coming])[0]?.lines).toEqual([coming, quiet]);
  });

  it('shows one direction: the one chosen, else one with something coming, else the closer', () => {
    const [bus] = near({ 'SF:next': [arrival('14', 1, 5)] });
    expect(bus === undefined ? null : [legToShow(bus, undefined)?.direction, legToShow(bus, 0)?.direction]).toEqual([1, 0]);
    const [quiet] = near({});
    expect(quiet === undefined ? null : legToShow(quiet, undefined)?.stopName).toBe('Near');
  });

  it('groups by walking time without losing a line', () => {
    const lines = near({ 'SF:near': [arrival('14', 0, 5)], 'SF:next': [arrival('14', 1, 5)], 'SF:tram': [arrival('J', 0, 30)] });
    const groups = byWalk(lines);
    expect(groups.map(({ label }) => label)).toEqual(['Right here', 'A longer walk']);
    expect(groups.flatMap((group) => group.lines)).toHaveLength(lines.length);
  });
});

describe('the copy kept for tunnels', () => {
  it('gives arrivals at every station except where a train ends', () => {
    const arrivals = railArrivals({ BA: [
      ['late', 'Yellow', 0, 'Antioch', [['p1', NOW + 900], ['end', NOW + 1000]]],
      ['soon', 'Yellow', 0, 'Antioch', [['p1', NOW + 60], ['end', NOW + 160]]],
    ] });
    expect(arrivals['BA:p1']?.map((a) => a[4])).toEqual(['soon', 'late']);
    expect(arrivals['BA:end']).toBeUndefined();
    // Only part of the trip was sent, so its last stop here is one to board at.
    expect(railArrivals({ BA: [['part', 'Yellow', 0, 'Antioch', [['p1', NOW + 60]], false]] })['BA:p1']).toHaveLength(1);
  });

  it('lists each station once by name, and no bus stops', () => {
    expect(stations(index).map(({ name }) => name)).toEqual(['24th St', 'Next', 'Too far', 'Tram'].filter((name) => name !== 'Next'));
  });
});

it('keeps the pinned platform from far away even with a full nearby request', () => {
  const remote = pinnedStops(index, { lat: 1, lon: 1 }, { 'SF:14': { direction: 1, stopId: 'SF:next' } });
  const arrivals = { 'SF:next': [arrival('14', 0, 2), arrival('14', 1, 6)] };
  const [saved] = nearbyLines(index, remote, arrivals, NOW);
  expect(saved?.legs[0]?.times.map(({ trip }) => trip)).toEqual(['t6']);
  const crowded: Parameters<typeof stopsToAsk>[0] = Array.from({ length: 90 }, (_, i) => [i, [{ stopId: 'SF:' + i, stopName: 'A', distance: i }]]);
  const query = stopsToAsk(crowded, stopsToAsk(remote));
  expect(query).toHaveLength(80);
  expect(query[0]).toBe('SF:next');
  expect(pinnedStops(index, at, { 'SF:14': { direction: 1, stopId: 'SF:near' } })).toEqual([]);
});
