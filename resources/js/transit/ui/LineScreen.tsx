import { useEffect, useState } from 'react';

import { clock } from '../clock';
import { distanceText } from '../geo';
import { fetchJson } from '../live';
import type { Leg } from '../nearby';
import { scheduleText } from '../schedule';
import type { Summary } from '../status';
import type { Direction, Line, RegionIndex, TripAnswer } from '../types';
import { Badge } from './Badge';
import { Icon } from './Icon';
import { Countdown } from './NearbyList';

export type TripStops = [stop: string, time: number][];

interface LineScreenProps {
  index: RegionIndex;
  line: Line;
  legs: Partial<Record<Direction, Leg>>;
  direction: Direction;
  closest: Partial<Record<Direction, { stopName: string; distance: number }>>;
  railTrips: ReadonlyMap<string, TripStops>;
  summary: Summary;
  pinned: boolean;
  savedHere: boolean;
  onSaveStop: () => void;
  now: number;
  clocks: boolean;
  /** Why the line could not be pinned, if it was not. */
  notice: string | null;
  locationNotice: string | null;
  online: boolean;
  onDirection: (direction: Direction) => void;
  onPin: () => void;
  onBack: () => void;
}

const SHOWN = 6;
const ONWARD = 6;

export function LineScreen({ index, line, legs, direction, closest, railTrips, summary, pinned, savedHere, onSaveStop, now, clocks, notice, locationNotice, online, onDirection, onPin, onBack }: LineScreenProps) {
  const leg = legs[direction];
  const stop = leg ?? closest[direction];
  const times = leg?.times.slice(0, SHOWN) ?? [];
  const trips = useTrips(index.region, line, times.map(({ trip }) => trip), railTrips, online);
  const names = useStopNames(index);
  const name = (id: string): string => names.get(`${line.agency}:${id}`) ?? id;
  const here = leg?.stopId.slice(line.agency.length + 1);
  const lead = leg?.times[leg.lead];
  const route = lead === undefined ? [] : (trips.get(lead.trip) ?? []);
  const onward = route.slice(route.findIndex(([id]) => id === here) + 1);
  const track = line.text === '000000' ? 'var(--mute)' : `#${line.color}`;

  return (
    <div className="screen">
      <header className="bar line-bar">
        <button type="button" className="square" aria-label="Back" onClick={onBack}><Icon name="back" size={26} /></button>
        <Badge line={line} />
        <div className="line-name"><h1>{line.name}</h1><small>{index.agencies[line.agency]}</small></div>
        <button type="button" className="square" aria-label="Pin this line" aria-description={leg && !pinned ? `From ${leg.stopName} toward ${leg.headsign}` : undefined} aria-pressed={pinned} onClick={onPin}><Icon name="pin" size={26} filled={pinned} /></button>
      </header>
      <main className="scroll line-body">
        {locationNotice !== null && <p className="notice" role="status">{locationNotice}</p>}
        {notice !== null && <p className="notice" role="status">{notice}</p>}
        <div role="group" aria-label="Direction" className="ways">
          {([0, 1] as const).filter((way) => line.headsigns[way] !== undefined).map((way) => (
            <button type="button" key={way} aria-pressed={way === direction} onClick={() => onDirection(way)}>To {legs[way]?.headsign ?? line.headsigns[way]}</button>
          ))}
        </div>
        {!clocks && summary.bad && <p className="notice"><strong>{summary.head}.</strong> {summary.text}</p>}
        {stop !== undefined && (
          <div>
            <h2>{stop.stopName}</h2>
            <small>{distanceText(stop.distance)} away{leg !== undefined && `, about ${Math.max(1, leg.walk)} min on foot`}</small>
            {leg && pinned && (savedHere
              ? <p className="notice" role="status">Pinned here toward {leg.headsign}</p>
              : <p><button type="button" className="link-button" onClick={onSaveStop}>Use this stop and direction for my pin</button></p>)}
          </div>
        )}
        {times.length > 0 ? (
          <ul className="arrivals">
            {times.map(({ time, trip }) => {
              const ahead = trips.get(trip)?.filter(([, at]) => at >= now) ?? [];
              const away = ahead.findIndex(([id]) => id === here);
              const next = ahead[0];

              return (
                <li key={trip}>
                  <Countdown time={time} now={now} timezone={index.timezone} clocks={clocks} />
                  <span className="arrival-where">
                    {away > 0 && <strong>{away === 1 ? '1 stop away' : `${away} stops away`}</strong>}
                    {away > 0 && next !== undefined && <small>Its next stop is {name(next[0])}</small>}
                    {away === 0 && <strong>This is its next stop</strong>}
                  </span>
                  {!clocks && <span className="arrival-clock">{clock(time, index.timezone, false)}</span>}
                </li>
              );
            })}
          </ul>
        ) : <p className="empty">{scheduleText(leg?.scheduled, now, index.timezone)}</p>}
        {onward.length > 0 && (
          <section>
            <h3>Where {leg?.lead === 0 ? 'the next one' : 'the one you can catch'} goes</h3>
            <ol className="onward" style={{ '--track': track } as React.CSSProperties}>
              {onward.slice(0, ONWARD).map(([id, time]) => <li key={`${id}-${time}`}><span>{name(id)}</span><small>{clock(time, index.timezone, false)}</small></li>)}
            </ol>
            {onward.length > ONWARD && <small>and {onward.length - ONWARD} more stops</small>}
          </section>
        )}
        <p className="credit"><a href={index.credit.url}>{index.credit.text}</a></p>
      </main>
    </div>
  );
}

function useStopNames(index: RegionIndex): ReadonlyMap<string, string> {
  const [names, setNames] = useState(() => new Map<string, string>());
  useEffect(() => setNames(new Map(index.stops.map(([id, name]) => [id, name]))), [index]);

  return names;
}

/** Each vehicle's remaining stops. Trains come with the offline copy; buses are asked for. */
function useTrips(region: string, line: Line, wanted: string[], railTrips: ReadonlyMap<string, TripStops>, online: boolean): ReadonlyMap<string, TripStops> {
  const [fetched, setFetched] = useState<ReadonlyMap<string, TripStops>>(new Map());
  const missing = wanted.filter((trip) => !railTrips.has(`${line.agency}:${trip}`)).slice(0, 4).join(',');

  useEffect(() => {
    if (!online || missing === '') return;
    let current = true;
    void Promise.allSettled(missing.split(',').map(async (trip) => {
      const answer = (await fetchJson(`/api/regions/${region}/trips/${line.agency}/${encodeURIComponent(trip)}`)) as TripAnswer;

      return [trip, answer.trip.stops] as const;
    })).then((results) => {
      if (current) setFetched(new Map(results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))));
    });

    return () => {
      current = false;
    };
  }, [region, line.agency, missing, online]);

  return new Map(wanted.flatMap((trip) => {
    const stops = railTrips.get(`${line.agency}:${trip}`) ?? fetched.get(trip);

    return stops === undefined ? [] : [[trip, stops] as const];
  }));
}
