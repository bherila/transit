import type { Region } from '../types';

const SAMPLES = [['14R', '#BF2B45', '#FFF'], ['Yellow', '#FFFF33', '#14181B'], ['J', '#A96614', '#FFF'], ['Local', '#DCDDDE', '#14181B']] as const;

interface WelcomeProps {
  onLocation: () => void;
  onChoose: () => void;
}

export function Welcome({ onLocation, onChoose }: WelcomeProps) {
  return (
    <main className="full full-dark">
      <div>
        <div className="samples" aria-hidden="true">{SAMPLES.map(([code, background, color]) => <span key={code} style={{ background, color }}>{code}</span>)}</div>
        <h1>See what’s leaving near you</h1>
        <p>Live Muni, BART and Caltrain times for the closest stops, nearest first.</p>
      </div>
      <div className="full-actions">
        <button type="button" className="big big-main" onClick={onLocation}>Use my location</button>
        <button type="button" className="big" onClick={onChoose}>Pick a place instead</button>
        <small>Your location stays on this device. We only ask our server about nearby stops.</small>
      </div>
    </main>
  );
}

interface OutsideProps {
  regions: Region[];
  onRegion: (key: string) => void;
  onChoose: () => void;
}

export function Outside({ regions, onRegion, onChoose }: OutsideProps) {
  const first = regions[0];

  return (
    <main className="full">
      <div>
        <h1>No live times here yet</h1>
        <p>You’re outside the areas this app covers. So far that’s {regions.map(({ name, agencies }) => `the ${name}: ${new Intl.ListFormat('en-GB').format(agencies)}`).join('; ')}.</p>
      </div>
      <div className="full-actions">
        {first !== undefined && <button type="button" className="big big-main" onClick={() => onRegion(first.key)}>Look around the {first.name}</button>}
        <button type="button" className="big" onClick={onChoose}>Choose a region</button>
      </div>
    </main>
  );
}
