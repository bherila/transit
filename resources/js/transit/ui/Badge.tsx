import type { Line } from '../types';

/** "Local Weekday" does not fit on a badge; its first word does. */
export const shortCode = (code: string): string => (code.length > 8 ? (code.split(' ')[0] ?? code) : code);

export function Badge({ line }: { line: Line }) {
  const code = shortCode(line.code);

  return (
    <span className={code.length > 6 ? 'badge badge-tiny' : code.length > 3 ? 'badge badge-small' : 'badge'} style={{ background: `#${line.color}`, color: line.text === '000000' ? '#14181B' : '#FFFFFF' }}>
      {code}
    </span>
  );
}
