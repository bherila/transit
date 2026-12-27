import { fireEvent, render, screen } from '@testing-library/react';

import { save } from '@/transit/saved';
import { App } from '@/transit/ui/App';

import { at, index } from './fixtures';

const original = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = original;
  localStorage.clear();
  history.replaceState(null, '', '/');
});

it('opens the saved platform on Forward after leaving Pinned, including after another direction change', async () => {
  save('place', { ...at, name: 'Here', agencies: ['SF'] });
  save('regions', { regions: [{ key: 'test' }], planned: [] });
  save('index:test', index);
  const account = {
    user: { id: '1', name: 'Sam' }, pins: { test: ['SF:14'] },
    targets: { test: { 'SF:14': { stopId: 'SF:farbus', direction: 0 } } }, revision: '1:1',
  };
  globalThis.fetch = jest.fn((url) => url === '/account'
    ? Promise.resolve({ ok: true, json: async () => account } as Response)
    : new Promise<Response>(() => {}));
  render(<App />);
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
  fireEvent.click(button('Pinned'));
  fireEvent.click(await screen.findByRole('button', { name: /To Out from Far bus/ }));
  expect(heading()).toBe('Far bus');
  fireEvent.click(button('Back'));
  fireEvent.click(await screen.findByRole('button', { name: 'All' }));
  expect(button(/To Out.*Near/)).toBeVisible();
  history.forward();
  await screen.findByRole('button', { name: 'Back' });
  expect(heading()).toBe('Far bus');
  fireEvent.click(button('To In'));
  fireEvent.click(button('To Out'));
  expect(location.hash).toContain('&pinned=1');
  expect(heading()).toBe('Far bus');
});
