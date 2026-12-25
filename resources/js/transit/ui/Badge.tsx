import { lineLabel } from '../lines';
import type { Line } from '../types';

export function Badge({ line }: { line: Line }) {
  const code = lineLabel(line);

  return (
    <span className={code.length > 8 ? 'badge badge-long' : code.length > 6 ? 'badge badge-tiny' : code.length > 3 ? 'badge badge-small' : 'badge'} style={{ background: `#${line.color}`, color: line.text === '000000' ? '#14181B' : '#FFFFFF' }}>
      {code}
    </span>
  );
}
