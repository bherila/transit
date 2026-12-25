import { clock } from '../clock';
import { distanceText } from '../geo';
import { lineLabel } from '../lines';
import type { Leg, NearbyLine } from '../nearby';
import { byWalk, legToShow, minutesUntil } from '../nearby';
import { scheduleText } from '../schedule';
import type { Direction } from '../types';
import { Badge } from './Badge';
import { Icon } from './Icon';

interface NearbyListProps {
  lines: NearbyLine[];
  agencies: Record<string, string>;
  now: number;
  timezone: string;
  /** Whether to show an agency's clock times: a countdown from old data promises more than it knows. */
  clocks: (agency: string) => boolean;
  /** The direction last chosen for each line. */
  ways: Record<string, Direction>;
  onWay: (line: string, direction: Direction) => void;
  onOpen: (line: string, direction: Direction) => void;
}

export function NearbyList({ lines, agencies, now, timezone, clocks, ways, onWay, onOpen }: NearbyListProps) {
  return byWalk(lines).map((group) => (
    <section key={group.label}>
      <h2 className="band">{group.label}</h2>
      <ul className="cards">
        {group.lines.map((nearby) => {
          const { id, line, legs } = nearby;
          const route = `${agencies[line.agency]} ${lineLabel(line)}`;
          const leg = legToShow(nearby, ways[id]);
          const other = legs.find(({ direction }) => direction !== leg?.direction);
          if (leg === undefined) return null;

          return (
            <li key={id} className="card">
              <span className="card-line" aria-hidden="true"><Badge line={line} /><small>{agencies[line.agency]}</small></span>
              <LegButton route={route} leg={leg} now={now} timezone={timezone} clocks={clocks(line.agency)} onOpen={() => onOpen(id, leg.direction)} />
              {other !== undefined && (
                <button type="button" className="swap" aria-label={`${route}: show the other direction, to ${other.headsign}`} onClick={() => onWay(id, other.direction)}><Icon name="swap" /></button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

interface LegButtonProps {
  route: string;
  leg: Leg;
  now: number;
  timezone: string;
  clocks: boolean;
  onOpen: () => void;
}

function LegButton({ route, leg, now, timezone, clocks, onOpen }: LegButtonProps) {
  const short = (time: number): string => (clocks || isFar(time, now) ? clock(time, timezone, false) : String(minutesUntil(time, now)));
  const lead = leg.times[leg.lead];
  const missed = leg.times[leg.lead - 1];
  const tooFar = (time: number): string => {
    if (clocks) return short(time);

    return minutesUntil(time, now) < 1 ? 'one there now' : `one in ${short(time)}`;
  };
  const later = leg.times.slice(leg.lead + 1, leg.lead + 3);

  return (
    <button type="button" className="leg" onClick={onOpen}>
      <span className="visually-hidden">{route}. </span>
      <span className="leg-to">
        <strong>To {leg.headsign}</strong>
        <small>
          {leg.stopName}, {distanceText(leg.distance)}{leg.walk > 2 && `, ${leg.walk}\u00A0min walk`}
          {missed !== undefined && `. Too far for the ${tooFar(missed.time)}`}
        </small>
      </span>
      {lead === undefined ? <span className="leg-none">{scheduleText(leg.scheduled, now, timezone)}</span> : (
        <span className="leg-times">
          <Countdown time={lead.time} now={now} timezone={timezone} clocks={clocks} />
          <small>{later.length > 0 ? `then ${later.map(({ time }) => short(time)).join(', ')}` : 'last one listed'}</small>
        </span>
      )}
    </button>
  );
}

interface CountdownProps {
  time: number;
  now: number;
  timezone: string;
  clocks: boolean;
}

/** Beyond this, a clock time is easier to use than a number of minutes. */
const FAR_SECONDS = 90 * 60;
const isFar = (time: number, now: number): boolean => time - now > FAR_SECONDS;

export function Countdown({ time, now, timezone, clocks }: CountdownProps) {
  const minutes = minutesUntil(time, now);
  if (clocks || isFar(time, now)) return <span className="count">{clock(time, timezone, false)}</span>;

  return <span className="count">{minutes < 1 ? 'Now' : <>{minutes}<span> min</span></>}</span>;
}
