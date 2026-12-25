import { render, screen } from '@testing-library/react';

import { useLocation } from '@/transit/location';
import { save } from '@/transit/saved';
import { App } from '@/transit/ui/App';

import { at, index } from './fixtures';

jest.mock('@/transit/location', () => ({ ...jest.requireActual('@/transit/location'), useLocation: jest.fn() }));

const originalFetch = globalThis.fetch;
const last = { ...at, accuracy: 10, at: Date.now() / 1000 - 3600 };

beforeEach(() => {
  save('use-location', true);
  save('regions', { regions: [{ key: 'test', bounds: [-1, -1, 1, 1] }], planned: [] });
  save('index:test', index);
  save('rail:test', { updated: { SF: Date.now() / 1000 }, trips: {} });
  // Keep the app on its cached answers.
  globalThis.fetch = jest.fn(() => new Promise<Response>(() => {}));
});

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
  globalThis.fetch = originalFetch;
});

it.each(['', '#line=SF%3A14&way=0'])('labels distances from a saved location even with fresh transit data on /%s', (hash) => {
  history.replaceState(null, '', '/' + hash);
  jest.mocked(useLocation).mockReturnValue({ position: last, state: 'denied', rough: false });
  const { rerender } = render(<App />);
  expect(screen.getByText(/using your last known location/i)).toBeVisible();

  jest.mocked(useLocation).mockReturnValue({ position: last, state: 'found', rough: false });
  rerender(<App />);
  expect(screen.queryByText(/using your last known location/i)).toBeNull();
});

it('identifies the default station when there was never a fix', () => {
  jest.mocked(useLocation).mockReturnValue({ position: null, state: 'unavailable', rough: false });
  render(<App />);
  expect(screen.getByText(/using the default station/i)).toBeVisible();
  expect(screen.queryByText(/last known location/i)).toBeNull();
});
