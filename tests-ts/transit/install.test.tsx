import { act, fireEvent, render, screen } from '@testing-library/react';

import { watchInstall } from '@/transit/install';
import { save } from '@/transit/saved';
import { Welcome } from '@/transit/ui/FullScreens';

const welcome = () => render(<Welcome onChoose={jest.fn()} onLocation={jest.fn()} />);
const install = () => screen.getByRole('button', { name: 'Install Nearby' });

it('offers a prompt even after an old banner dismissal, consumes it once, and hides after installation', async () => {
  save('install-dismissed', true);
  window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  watchInstall();
  welcome();
  const prompt = jest.fn().mockResolvedValue({ outcome: 'dismissed' });
  const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => { window.dispatchEvent(offer); });
  expect(offer.defaultPrevented).toBe(true);
  expect(prompt).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(install()); });
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(install()).toBeEnabled();
  let resolve!: (result: { outcome: 'accepted' }) => void;
  const delayed = new Promise((done) => { resolve = done; });
  act(() => { window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: () => delayed })); });
  fireEvent.click(install());
  expect(install()).toBeDisabled();
  const next = jest.fn().mockResolvedValue({ outcome: 'accepted' });
  act(() => { window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: next })); });
  await act(async () => { resolve({ outcome: 'accepted' }); });
  await act(async () => { fireEvent.click(install()); });
  expect(next).toHaveBeenCalledTimes(1);
  expect(prompt).toHaveBeenCalledTimes(1);
  act(() => { window.dispatchEvent(new Event('appinstalled')); });
  expect(screen.queryByRole('button', { name: 'Install Nearby' })).toBeNull();
});
