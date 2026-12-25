import type { Arrival, Line, RegionIndex } from '@/transit/types';

const line = (agency: string, code: string, mode: number): Line => ({ agency, code, name: code, color: '000000', text: 'FFFFFF', mode, headsigns: { 0: 'Out', 1: 'In' } });

/** One place at 0,0 with stops due north; 0.001 degrees is 111 m, a two minute walk. */
export const index: RegionIndex = {
  region: 'test', name: 'Test', timezone: 'America/Los_Angeles', credit: { text: 'Data', url: 'https://example.test' },
  agencies: { SF: 'Muni', BA: 'BART' },
  lines: [line('SF', '14', 3), line('SF', 'J', 0), line('BA', 'Yellow', 1)],
  stops: [
    ['SF:near', 'Near', 0.001, 0, [0]],
    ['SF:next', 'Next', 0.002, 0, [0, 1]],
    ['SF:tram', 'Tram', 0.009, 0, [2, 3]],
    ['SF:farbus', 'Far bus', 0.012, 0, [0]],
    ['BA:p1', '24th St', 0.015, 0, [4]],
    ['BA:p2', '24th St', 0.0151, 0, [5]],
    ['SF:toofar', 'Too far', 0.03, 0, [2]],
  ],
};

export const at = { lat: 0, lon: 0 };
export const NOW = 1_798_176_700;
export const arrival = (code: string, direction: 0 | 1, minutes: number, trip = `t${minutes}`): Arrival => [code, direction, 'Somewhere', NOW + minutes * 60, trip];
