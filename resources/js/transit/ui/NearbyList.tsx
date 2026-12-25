import { clock } from '../clock';
import { distanceText } from '../geo';
import type { Leg, NearbyLine } from '../nearby';
import { byWalk, minutesUntil } from '../nearby';
import { Badge } from './Badge';

interface NearbyListProps {
  lines: NearbyLine[];
  agencies: Record<string, string>;
  now: number;
  timezone: string;
  /** Whether to show an agency's clock times: a countdown from old data promises more than it knows. */
  clocks: (agency: string) => boolean;
  onOpen: (line: string, direction: 0 | 1) => void;
}

export function NearbyList({ lines, agencies, now, timezone, clocks, onOpen }: NearbyListProps) {
  return byWalk(lines).map((group) => (
    <section key={group.label}>
      <h2 className="band">{group.label}</h2>
      <ul className="cards">
        {group.lines.map(({ id, line, legs }) => (
          <li key={id} className="card">
            <span className="card-line"><Badge line={line} /><small>{agencies[line.agency]}</small></span>
            <span className="card-legs">
              {legs.map((leg) => <LegRow key={leg.direction} leg={leg} now={now} timezone={timezone} clocks={clocks(line.agency)} onOpen={() => onOpen(id, leg.direction)} />)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}

interface LegRowProps {
  leg: Leg;
  now: number;
  timezone: string;
  clocks: boolean;
  onOpen: () => void;
}

function LegRow({ leg, now, timezone, clocks, onOpen }: LegRowProps) {
  const short = (time: number): string => (clocks ? clock(time, timezone, false) : String(minutesUntil(time, now)));
  const lead = leg.times[leg.lead];
  const missed = leg.times[leg.lead - 1];
  const later = leg.times.slice(leg.lead + 1, leg.lead + 3);
  if (lead === undefined) return null;

  return (
    <button type="button" className="leg" onClick={onOpen}>
      <span className="leg-to">
        <strong>{leg.headsign}</strong>
        <small>
          {distanceText(leg.distance)}{leg.walk > 2 ? `, ${leg.walk} min walk` : ' away'}
          {missed !== undefined && `. Too far for the ${clocks ? short(missed.time) : `one in ${short(missed.time)}`}`}
        </small>
      </span>
      <span className="leg-times">
        <Countdown time={lead.time} now={now} timezone={timezone} clocks={clocks} />
        <small>{later.length > 0 ? `then ${later.map(({ time }) => short(time)).join(', ')}` : 'last one listed'}</small>
      </span>
    </button>
  );
}

interface CountdownProps {
  time: number;
  now: number;
  timezone: string;
  clocks: boolean;
}

export function Countdown({ time, now, timezone, clocks }: CountdownProps) {
  const minutes = minutesUntil(time, now);
  if (clocks) return <span className="count">{clock(time, timezone, false)}</span>;

  return <span className="count">{minutes < 1 ? 'Now' : <>{minutes}<span> min</span></>}</span>;
}
