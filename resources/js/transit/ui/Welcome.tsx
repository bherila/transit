import { useState } from 'react';

import { nearbyLines } from '../nearby';
import type { Arrival, RegionIndex } from '../types';
import { Badge } from './Badge';
import { BayArt } from './BayArt';
import { Icon } from './Icon';
import { InstallButton } from './InstallButton';
import { Countdown } from './NearbyList';
import { ToolboxLink } from './ToolboxLink';

interface WelcomeProps {
  onLocation: () => void;
  onChoose: () => void;
}

export function Welcome({ onLocation, onChoose }: WelcomeProps) {
  return (
    <div className="home">
      <header className="home-nav">
        <div className="wordmark"><img src="/icons/icon-192.png" alt="" width="38" height="38" />Nearby</div>
        <ToolboxLink />
        <InstallButton />
      </header>
      <main>
        <section className="intro">
          <div>
            <p className="kicker"><span className="route-dots" aria-hidden="true" />San Francisco Bay Area</p>
            <h1>Catch your<br />next ride.</h1>
            <p className="summary">Live Muni, BART and Caltrain departures, starting with the stops closest to you.</p>
            <div className="home-actions">
              <button type="button" onClick={onLocation}><Icon name="locate" size={20} />Use my location</button>
              <button type="button" onClick={onChoose}><Icon name="search" size={19} />Pick a place</button>
            </div>
            <small>Your location stays on this device. No account needed.</small>
          </div>
          <BayArt />
        </section>
        <WalkDemo />
        <section className="home-tips" aria-label="Using Nearby">
          <div><Icon name="swap" /><h2>Going the other way?</h2><p>Switch directions on a line. Nearby remembers which way you ride.</p></div>
          <div><Icon name="pin" /><h2>Keep your lines handy</h2><p>Pin a line to check for delays from anywhere. Sign in to sync pins across devices.</p></div>
          <div><Icon name="offline" /><h2>Heading underground?</h2><p>Open Nearby before you lose signal. You’ll see saved times and when they were last updated.</p></div>
        </section>
      </main>
      <footer>Bay Area transit data from <a href="https://511.org/">511.org</a>. Walking times are estimates.</footer>
    </div>
  );
}

// The same arrival selection and badges as the live board, with fixed sample
// times. Exploring it needs neither geolocation nor a live feed.
const sample: RegionIndex = {
  region: 'demo', name: 'Powell Street', timezone: 'America/Los_Angeles',
  agencies: { SF: 'Muni', BA: 'BART' }, credit: { text: '', url: '' }, stops: [],
  lines: [
    { agency: 'SF', code: 'N', name: 'Judah', color: '175C9A', text: 'FFFFFF', mode: 0, headsigns: {} },
    { agency: 'BA', code: 'Yellow', name: 'Yellow', color: 'FFDF42', text: '000000', mode: 1, headsigns: {} },
    { agency: 'SF', code: 'M', name: 'Ocean View', color: '287456', text: 'FFFFFF', mode: 0, headsigns: {} },
  ],
};
function rides(code: string, headsign: string, minutes: number[]): Arrival[] {
  return minutes.map((min) => [code, 0, headsign, min * 60, String(min)]);
}

const arrivals = {
  N: rides('N', 'Ocean Beach', [2, 7, 16, 24]),
  Yellow: rides('Yellow', 'Antioch', [3, 6, 13, 22]),
  M: rides('M', 'Balboa Park', [1, 8, 14, 23]),
};

function WalkDemo() {
  const [minutes, setMinutes] = useState(5);
  const board = nearbyLines(sample, sample.lines.map((line, i) => [i * 2, [
    { stopId: line.code, stopName: sample.name, distance: minutes * 60 },
  ]]), arrivals, 0);

  return (
    <section className="walk-demo" aria-labelledby="walk-heading">
      <div>
        <h2 id="walk-heading">Can you make it?</h2>
        <p>Change the walk to Powell Street. Nearby puts the first ride you can catch up front.</p>
        <div className="walk-buttons" role="group" aria-label="Walking time">
          {[2, 5, 10].map((n) => <button type="button" key={n} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>{n} min</button>)}
        </div>
      </div>
      <div className="demo-board">
        <h3><Icon name="locate" size={18} />Powell Street<span>Sample times</span></h3>
        <ul aria-live="polite" aria-atomic="true">
          {board.map(({ id, line, legs }) => {
            const leg = legs[0];
            const next = leg?.times[leg.lead];
            if (leg === undefined || next === undefined) return null;

            return (
              <li key={id}>
                <Badge line={line} />
                <div><strong>{leg.headsign}</strong><small>{sample.agencies[line.agency]} · {line.name}</small></div>
                <Countdown time={next.time} now={0} timezone={sample.timezone} clocks={false} />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
