import { isStale, staleNotice } from '@/transit/fresh';

import { index, NOW } from './fixtures';

describe('how old the times are', () => {
  it('is judged for each agency, so one that works does not hide one that stopped', () => {
    const ages = { updated: { SF: NOW - 900, BA: NOW - 20 }, stale: { SF: 300, BA: 300 } };
    expect([isStale(ages, 'SF', NOW), isStale(ages, 'BA', NOW)]).toEqual([true, false]);
    expect(staleNotice(ages, index, ['SF', 'BA'], NOW)).toMatch(/^Muni times stopped at /);
    expect(staleNotice(ages, index, ['BA'], NOW)).toBeNull();
  });

  it('allows for an agency that is read less often', () => {
    expect(isStale({ updated: { CT: NOW - 500 }, stale: { CT: 720 } }, 'CT', NOW)).toBe(false);
    expect(isStale({ updated: { CT: NOW - 500 }, stale: {} }, 'CT', NOW)).toBe(true);
  });

  it('says so when nothing is coming in', () => {
    expect(staleNotice({ updated: {}, stale: {} }, index, ['SF', 'BA'], NOW)).toBe('No live times right now');
    expect(staleNotice({ updated: { SF: null, BA: NOW }, stale: {} }, index, ['SF', 'BA'], NOW)).toBe('No live Muni times right now');
  });
});
