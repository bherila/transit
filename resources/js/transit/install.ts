type Choice = { outcome: 'accepted' | 'dismissed' };

/** A native install offer expires after one user gesture. */
interface InstallPrompt extends Event {
  prompt: () => Promise<Choice | void>;
  userChoice?: Promise<Choice>;
}

export type InstallOffer = { kind: 'help' | 'pending' | 'installed' } | { kind: 'button'; install: () => void };

let offer: InstallOffer = { kind: 'help' };
const listeners = new Set<() => void>();

function set(next: InstallOffer): void {
  offer = next;
  for (const listener of listeners) listener();
}

export function isInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true;
}

export const isAppleMobile = (agent = navigator.userAgent, touches = navigator.maxTouchPoints): boolean => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1);

/** Called before mounting React so an early offer survives navigation inside the app. */
export function watchInstall(): void {
  if (isInstalled()) {
    set({ kind: 'installed' });

    return;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    if (offer.kind === 'installed') return;
    event.preventDefault();
    const available: InstallOffer = { kind: 'button', install: () => {
      if (offer !== available) return;
      const pending: InstallOffer = { kind: 'pending' };
      set(pending);
      // Stay in the click handler. A deferred prompt loses user activation.
      void showPrompt(event as InstallPrompt).then((accepted) => {
        if (offer === pending) set({ kind: accepted ? 'installed' : 'help' });
      });
    } };
    set(available);
  });
  window.addEventListener('appinstalled', () => set({ kind: 'installed' }));
}

async function showPrompt(event: InstallPrompt): Promise<boolean> {
  try {
    const choice = await event.prompt() ?? await event.userChoice;

    return choice?.outcome === 'accepted';
  } catch {
    return false;
  }
}

export const installOffer = {
  get: (): InstallOffer => offer,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
  },
};
