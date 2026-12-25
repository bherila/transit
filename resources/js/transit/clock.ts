const formats = new Map<string, Intl.DateTimeFormat>();

/** "9:31 PM" in the region's own time, whatever the phone is set to. */
export function clock(time: number, timezone: string, period = true): string {
  let format = formats.get(timezone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: timezone });
    formats.set(timezone, format);
  }
  const text = format.format(new Date(time * 1000)).replace(/\u202f/g, ' ');

  return period ? text : text.replace(/ [AP]M$/, '');
}

export function ago(seconds: number): string {
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${Math.floor(seconds / 10) * 10} sec ago`;

  return `${Math.floor(seconds / 60)} min ago`;
}
