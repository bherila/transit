import type { Region } from '../types';

export { Welcome } from './Welcome';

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
