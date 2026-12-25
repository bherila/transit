import { lineLabel } from '../lines';
import type { Line } from '../types';

// Older offline indexes only guaranteed 3:1. Small badges need at least 4.5:1.
function badgeInk(color: string): string {
  const linear = (offset: number): number => {
    const channel = parseInt(color.slice(offset, offset + 2), 16) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);

  return 1.05 / (luminance + 0.05) >= 4.5 ? '#FFFFFF' : '#000000';
}

export function Badge({ line }: { line: Line }) {
  const code = lineLabel(line);

  return (
    <span className={code.length > 8 ? 'badge badge-long' : code.length > 6 ? 'badge badge-tiny' : code.length > 3 ? 'badge badge-small' : 'badge'} style={{ background: `#${line.color}`, color: badgeInk(line.color) }}>
      {code}
    </span>
  );
}
