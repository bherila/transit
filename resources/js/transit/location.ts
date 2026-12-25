import { useEffect, useState } from 'react';

import { meters } from './geo';
import { load, save } from './saved';
import type { Position } from './types';

export type LocationState = 'off' | 'finding' | 'found' | 'denied' | 'unavailable';

/** A position, the radius in metres the device is fairly sure of, and when (seconds). */
export interface Fix extends Position {
  accuracy: number;
  at: number;
}

/** Shifts shorter than this are noise, and would make the distances flicker. */
const NOISE_METERS = 8;
/** How fast an old fix stops describing where a person on foot is. */
const METERS_PER_SECOND = 1.5;
/** Wider than this, the closest stops are a guess. */
const ROUGH_METERS = 300;
/** Phones often start with a rough fix and improve it, so give them this long before saying anything. */
const SETTLE_MS = 8_000;
const RECENT_SECONDS = 120;

/**
 * The better of two fixes. Phones mix good ones from GPS with rough ones from cell towers, so a
 * rough one replaces a good one only when it is old, or when it shows the person has moved.
 */
export function betterFix(last: Fix | null, next: Fix): Fix {
  if (last === null || isEarlier(last, next.at)) return next;

  const moved = meters(last, next);
  const lastAccuracy = last.accuracy + Math.max(0, next.at - last.at) * METERS_PER_SECOND;
  if (next.accuracy > lastAccuracy && moved <= next.accuracy) return last;
  if (moved < NOISE_METERS && next.accuracy > last.accuracy * 0.7) return { ...last, accuracy: Math.max(last.accuracy, next.accuracy), at: next.at };

  return next;
}

export const isRough = (fix: Fix): boolean => fix.accuracy > ROUGH_METERS;

interface Located {
  position: Fix | null;
  state: LocationState;
  /** The device has had time to do better and still only knows roughly. */
  rough: boolean;
}

/** The device's position while `on`. It stays on the device: only stop ids are sent anywhere. */
export function useLocation(on: boolean): Located {
  // Saved by an earlier version, it has no accuracy or time, and any new fix is better.
  const [position, setPosition] = useState<Fix | null>(() => {
    const saved = load<Position & Partial<Fix>>('position');

    return saved === null ? null : { ...saved, accuracy: saved.accuracy ?? 10_000, at: saved.at ?? 0 };
  });
  const [state, setState] = useState<LocationState>('off');
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!on || !('geolocation' in navigator)) {
      setState(on ? 'unavailable' : 'off');

      return;
    }

    let watch: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = (): void => {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
      clearTimeout(timer);
    };
    const start = (): void => {
      stop();
      setState('finding');
      setSettled(false);
      timer = setTimeout(() => setSettled(true), SETTLE_MS);
      watch = navigator.geolocation.watchPosition(
        ({ coords }) => {
          const next: Fix = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, at: Date.now() / 1000 };
          setState('found');
          setPosition((last) => {
            const best = betterFix(last, next);
            if (best !== last) save('position', best);

            return best;
          });
        },
        (error) => setState(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      );
    };
    // Phones pause this while the app is in the background, and do not always resume it.
    const visible = (): void => (document.visibilityState === 'visible' ? start() : stop());

    visible();
    document.addEventListener('visibilitychange', visible);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [on]);

  return { position, state, rough: settled && state === 'found' && position !== null && isRough(position) };
}

/** Whether what is shown is from an earlier visit, and may be somewhere else entirely. */
export const isEarlier = (fix: Fix, now: number): boolean => now - fix.at > RECENT_SECONDS;
