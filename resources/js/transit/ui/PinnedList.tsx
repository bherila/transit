import { clock } from '../clock';
import { distanceText } from '../geo';
import type { Leg } from '../nearby';
import { lineId, minutesUntil } from '../nearby';
import { scheduleText } from '../schedule';
import type { Summary } from '../status';
import type { Line } from '../types';
import { Badge } from './Badge';

export interface PinnedLine {
  line: Line;
  leg: Leg | undefined;
  missing: boolean;
  summary: Summary;
  closest: { stopName: string; distance: number } | null;
}

interface PinnedListProps {
  pinned: PinnedLine[];
  now: number;
  timezone: string;
  clocks: (agency: string) => boolean;
  agencies: Record<string, string>;
  onOpen: (line: string) => void;
}

/** Two miles: further than that, the closest stop is not worth naming. */
const NEAR_METERS = 3200;

export function PinnedList({ pinned, agencies, now, timezone, clocks, onOpen }: PinnedListProps) {
  return (
    <ul className="cards">
      {pinned.map(({ line, summary, closest, leg, missing }) => (
        <li key={lineId(line)}>
          <button type="button" className="pinned" onClick={() => onOpen(lineId(line))}>
            <span className="card-line"><Badge line={line} /><small>{agencies[line.agency]}</small></span>
            <span className="pinned-status">
              {leg && <>
                <strong>To {leg.headsign} from {leg.stopName}</strong>
                <span>{leg.times.length === 0 ? scheduleText(leg.scheduled, now, timezone) : leg.times.slice(0, 3).map(({ time }) => {
                  const minutes = minutesUntil(time, now);

                  return clocks(line.agency) || minutes > 90 ? clock(time, timezone) : minutes === 0 ? 'Now' : `${minutes} min`;
                }).join(' · ')}</span>
              </>}
              <strong className={summary.bad ? 'flag' : ''}>{summary.head}</strong>
              {summary.text !== '' && <span>{summary.text}</span>}
              {missing && <small>Saved stop unavailable. Open this line to choose another.</small>}
              {!leg && !missing && <small>{closest !== null && closest.distance < NEAR_METERS ? `Nearest stop: ${closest.stopName}, ${distanceText(closest.distance)}` : 'Not near you right now'}</small>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
