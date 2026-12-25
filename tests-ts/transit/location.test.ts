import type { Fix } from '@/transit/location';
import { betterFix, isRough } from '@/transit/location';

/** Metres north of one place; 0.00001 degrees is 1.11 m. */
const fix = (north: number, accuracy: number, at = 0): Fix => ({ lat: 37.7522 + (north / 1.11195) * 0.00001, lon: -122.4186, accuracy, at });

describe('choosing between fixes', () => {
  it('takes a better one however small the correction', () => {
    const good = fix(15, 10, 2);
    expect(betterFix(fix(0, 1500), good)).toBe(good);
    expect(betterFix(fix(0, 40), good)).toBe(good);
  });

  it('does not let a rough one replace a good one while the person could still be there', () => {
    const good = fix(0, 10);
    expect(betterFix(good, fix(400, 900, 3))).toBe(good);
  });

  it('takes a rough one when it shows the person has moved, or the good one is old', () => {
    const away = fix(2000, 900, 3);
    expect(betterFix(fix(0, 10), away)).toBe(away);
    const later = fix(50, 100, 120);
    expect(betterFix(fix(0, 10), later)).toBe(later);
  });

  it('does not renew an expired precise position from a rough reading at the same coordinates', () => {
    const old = fix(0, 10);
    for (const now of [121, 3600]) {
      const rough = fix(1, 1000, now);
      expect(betterFix(old, rough)).toBe(rough);
    }
  });

  it('preserves the radius of a less accurate fix when suppressing coordinate jitter', () => {
    const precise = fix(0, 10);
    expect(betterFix(precise, fix(1, 150, 100))).toEqual(fix(0, 150, 100));
  });

  it('ignores jitter but follows a walk', () => {
    expect(betterFix(fix(0, 10), fix(4, 10, 5))).toEqual(fix(0, 10, 5));
    const step = fix(12, 10, 8);
    expect(betterFix(fix(0, 10), step)).toBe(step);
  });

  it('knows a guess from a location', () => {
    expect([isRough(fix(0, 60)), isRough(fix(0, 2000))]).toEqual([false, true]);
  });
});
