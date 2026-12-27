import { fireEvent, render, screen } from '@testing-library/react';

import { save } from '@/transit/saved';

import { at, index } from './fixtures';

const original = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = original;
  localStorage.clear();
});

it('shows account-only lines for a decision before syncing older offline changes', async () => {
  save('place', { ...at, name: 'Here', agencies: ['SF'] });
  save('regions', { regions: [{ key: 'test' }], planned: [] });
  save('index:test', index);
  save('pins', { test: [] });
  save('pins-synced', { user: '1', changed: true });
  const { App } = await import('@/transit/ui/App');
  const account = {
    user: { id: '1', name: 'Sam' }, pins: { test: ['SF:14', 'SF:J'] }, targets: {}, revision: '1:1',
  };
  const saves: unknown[] = [];
  globalThis.fetch = jest.fn((url, request) => {
    if (url === '/account') return Promise.resolve({ ok: true, json: async () => account } as Response);
    if (url === '/account/pins' && typeof request?.body === 'string') {
      saves.push(JSON.parse(request.body));

      return Promise.resolve({ ok: true, status: 204 } as Response);
    }

    return new Promise<Response>(() => {});
  });
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Review offline pin changes/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Unpin SF 14 (test)' }));
  expect(saves).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Keep SF J (test)' }));
  await screen.findByText(/Pins are saved to your account/);
  expect(saves).toMatchObject([{ pins: { test: ['SF:J'] }, revision: '1:1' }]);
});
