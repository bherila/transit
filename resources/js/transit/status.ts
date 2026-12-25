import type { LineStatus } from './types';

export interface Summary {
  bad: boolean;
  head: string;
  text: string;
}

const sentence = (text: string): string => (text === '' || /[.!?]$/.test(text) ? text : `${text}.`);

/** One line's status in words. `vehicles` is "trains" or "buses". */
export function summarize(status: LineStatus | undefined, vehicles: string): Summary {
  if (status === undefined) return { bad: false, head: 'Status not available', text: '' };

  const { running, alerts } = status;
  const severe = alerts.filter((alert) => alert.severe);
  const notes = [...severe, ...alerts.filter((alert) => !alert.severe)]
    .slice(0, 2)
    .map((alert) => sentence(alert.text !== '' && alert.severe ? alert.text : alert.title));

  const late = running?.late ?? 0;
  const trips = running?.trips ?? 0;
  const worst = Math.round((running?.worst ?? 0) / 60);
  const lateText = late === 0 ? [] : [`${late} of ${trips} ${vehicles} ${late === 1 ? 'is' : 'are'} ${late === 1 ? `${worst} min late` : `at least 5 min late, the worst by about ${worst}`}.`];

  // One late vehicle is ordinary. Two, and a third of them, is a line running late.
  if (severe.length > 0) return { bad: true, head: 'Delays reported', text: [...notes, ...lateText].join(' ') };
  if (late >= 2 && late * 3 >= trips) return { bad: true, head: `Some ${vehicles} late`, text: [...lateText, ...notes].join(' ') };
  if (running?.unknown) return { bad: false, head: late > 0 ? 'Some delays reported' : 'Running, delays unknown', text: [...lateText, ...notes].join(' ') };
  if (trips === 0) return { bad: false, head: 'Nothing running right now', text: notes.join(' ') };

  return { bad: false, head: late > 0 ? 'Mostly on time' : 'On time', text: [...lateText, ...notes].join(' ') };
}
