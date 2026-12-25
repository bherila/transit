import { clock } from '@/transit/clock';
import { summarize } from '@/transit/status';
import type { LineAlert } from '@/transit/types';

const alert = (change: Partial<LineAlert>): LineAlert => ({ severe: false, title: '', text: '', url: '', at_stops: false, ...change });

describe('line status', () => {
  it('needs more than one late vehicle to call a line late', () => {
    expect(summarize({ running: { trips: 8, late: 1, worst: 744 }, alerts: [] }, 'buses')).toEqual({ bad: false, head: 'Mostly on time', text: '1 of 8 buses is 12 min late.' });
    expect(summarize({ running: { trips: 6, late: 2, worst: 571 }, alerts: [] }, 'trains')).toEqual({ bad: true, head: 'Some trains late', text: '2 of 6 trains are at least 5 min late, the worst by about 10.' });
  });

  it('does not assume a missing delay is zero', () => {
    const running = { trips: 2, late: 0, worst: 0, unknown: true };
    expect(summarize({ running, alerts: [] }, 'trains').head).toBe('Running, delays unknown');
    expect(summarize({ running: { ...running, late: 1, worst: 480 }, alerts: [] }, 'trains').text).toContain('8 min late');
  });

  it('puts a serious alert first and does not raise the alarm for an elevator', () => {
    const elevator = alert({ title: 'Elevator out at Van Ness', at_stops: true });
    expect(summarize({ running: { trips: 4, late: 0, worst: 0 }, alerts: [elevator] }, 'trains')).toEqual({ bad: false, head: 'On time', text: 'Elevator out at Van Ness.' });
    const both = summarize({ running: null, alerts: [elevator, alert({ severe: true, title: 'BART alert', text: 'Expect 30-minute delays.' })] }, 'trains');
    expect(both).toEqual({ bad: true, head: 'Delays reported', text: 'Expect 30-minute delays. Elevator out at Van Ness.' });
  });

  it('does not claim a line is on time when nothing is running or nothing is known', () => {
    expect(summarize({ running: null, alerts: [] }, 'trains').head).toBe('Nothing running right now');
    expect(summarize(undefined, 'trains').head).toBe('Status not available');
  });

  it("shows the region's time, not the phone's", () => {
    expect(clock(1_798_176_700, 'America/Los_Angeles')).toBe('9:31 PM');
    expect(clock(1_798_176_700, 'America/New_York', false)).toBe('12:31');
  });
});
