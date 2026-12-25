import { distanceText } from '../geo';
import { lineId } from '../nearby';
import type { Summary } from '../status';
import type { Line } from '../types';
import { Badge } from './Badge';

export interface PinnedLine {
  line: Line;
  summary: Summary;
  closest: { stopName: string; distance: number } | null;
}

interface PinnedListProps {
  pinned: PinnedLine[];
  agencies: Record<string, string>;
  onOpen: (line: string) => void;
}

/** Two miles: further than that, the closest stop is not worth naming. */
const NEAR_METERS = 3200;

export function PinnedList({ pinned, agencies, onOpen }: PinnedListProps) {
  return (
    <ul className="cards">
      {pinned.map(({ line, summary, closest }) => (
        <li key={lineId(line)}>
          <button type="button" className="pinned" onClick={() => onOpen(lineId(line))}>
            <span className="card-line"><Badge line={line} /><small>{agencies[line.agency]}</small></span>
            <span className="pinned-status">
              <strong className={summary.bad ? 'flag' : ''}>{summary.head}</strong>
              {summary.text !== '' && <span>{summary.text}</span>}
              <small>{closest !== null && closest.distance < NEAR_METERS ? `Nearest stop: ${closest.stopName}, ${distanceText(closest.distance)}` : 'Not near you right now'}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
