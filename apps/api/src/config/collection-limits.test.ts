import { describe, expect, it } from 'vitest';
import { collectionLimits, getCollectionLimits } from './collection-limits.ts';

describe('collection-limits', () => {
  it('returns the limits of the role', () => {
    expect(getCollectionLimits('admin')).toBe(collectionLimits.admin);
    expect(getCollectionLimits('user')).toBe(collectionLimits.user);
  });

  it('gives the stricter User limits to an unknown role', () => {
    expect(getCollectionLimits('')).toBe(collectionLimits.user);
    expect(getCollectionLimits('owner')).toBe(collectionLimits.user);
  });
});
