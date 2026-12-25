import { useEffect, useState } from 'react';

import { meters } from './geo';
import { load, save } from './saved';
import type { Position } from './types';

export type LocationState = 'off' | 'finding' | 'found' | 'denied' | 'unavailable';

/** Moves shorter than this are the phone changing its mind, not the person. */
const MOVED_METERS = 25;

/** The device's position while `on`. It stays on the device: only stop ids are sent anywhere. */
export function useLocation(on: boolean): { position: Position | null; state: LocationState } {
  const [position, setPosition] = useState<Position | null>(() => load<Position>('position'));
  const [state, setState] = useState<LocationState>('off');

  useEffect(() => {
    if (!on || !('geolocation' in navigator)) {
      setState(on ? 'unavailable' : 'off');

      return;
    }

    setState('finding');
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const next = { lat: coords.latitude, lon: coords.longitude };
        setState('found');
        setPosition((last) => {
          if (last !== null && meters(last, next) < MOVED_METERS) return last;
          save('position', next);

          return next;
        });
      },
      (error) => setState(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    );

    return () => navigator.geolocation.clearWatch(watch);
  }, [on]);

  return { position, state };
}
