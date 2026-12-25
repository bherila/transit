import { clock } from './clock';
import type { LiveState } from './live';
import type { RegionIndex } from './types';

/** For answers saved before the server sent its own limits. */
const STALE_SECONDS = 300;

type Ages = Pick<LiveState, 'updated' | 'stale'>;

/** Whether an agency's data is too old for a countdown, whatever the other agencies are doing. */
export function isStale({ updated, stale }: Ages, agency: string, now: number): boolean {
  const at = updated[agency] ?? null;

  return at === null || now - at > (stale[agency] ?? STALE_SECONDS);
}

export const newest = ({ updated }: Ages, agencies: string[]): number => Math.max(0, ...agencies.map((agency) => updated[agency] ?? 0));

/** What to say about the agencies on screen that have stopped updating, or null when none has. */
export function staleNotice(ages: Ages, index: RegionIndex, agencies: string[], now: number): string | null {
  const stopped = agencies.filter((agency) => isStale(ages, agency, now));
  if (stopped.length === 0) return null;

  const all = stopped.length === Object.keys(index.agencies).length;
  const who = all ? '' : `${new Intl.ListFormat('en-US').format(stopped.map((agency) => index.agencies[agency] ?? agency))} `;
  const last = newest(ages, stopped);

  if (last === 0) return `No live ${who}times right now`;

  return `${who === '' ? 'Live times' : `${who}times`} stopped at ${clock(last, index.timezone)}`;
}
