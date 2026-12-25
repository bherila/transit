import { load, save } from './saved';

/** Chrome and Edge fire this when the app can be installed; it is not in TypeScript's types. */
interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallOffer = { kind: 'none' } | { kind: 'button'; install: () => void } | { kind: 'iphone' };

const NONE: InstallOffer = { kind: 'none' };
let offer: InstallOffer = NONE;
const listeners = new Set<() => void>();

function set(next: InstallOffer): void {
  offer = next;
  for (const listener of listeners) listener();
}

export function isInstalled(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** iPads say they are Macs, but no Mac has a touch screen. */
export const isAppleMobile = (agent = navigator.userAgent, touches = navigator.maxTouchPoints): boolean => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1);

/** Call once, before the page renders: the browser may offer to install at any moment. */
export function watchInstall(): void {
  if (isInstalled() || load<boolean>('install-dismissed') === true) return;

  if (isAppleMobile()) {
    set({ kind: 'iphone' });

    return;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    set({ kind: 'button', install: () => void (event as InstallPrompt).prompt().finally(() => set(NONE)) });
  });
  window.addEventListener('appinstalled', () => set(NONE));
}

export function dismissInstall(): void {
  save('install-dismissed', true);
  set(NONE);
}

export const installOffer = {
  get: (): InstallOffer => offer,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
  },
};
