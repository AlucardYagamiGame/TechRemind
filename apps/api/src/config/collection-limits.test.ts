import { describe, expect, it } from 'vitest';
import {
  collectionFieldMaxLength,
  importContentMaxLength,
  collectionLimits,
  collectionTitleMaxLength,
  getCollectionLimits,
} from './collection-limits.ts';

describe('collection-limits', () => {
  it('has the User limits', () => {
    expect(collectionLimits.user).toEqual({
      collections: 20,
      questionsPerCollection: 100,
      itemsPerImport: 100,
    });
  });

  it('has the Admin limits', () => {
    expect(collectionLimits.admin).toEqual({
      collections: 50,
      questionsPerCollection: 200,
      itemsPerImport: 200,
    });
  });

  it('gives the Admin a higher limit than the User for every value', () => {
    const { user, admin } = collectionLimits;
    expect(admin.collections).toBeGreaterThan(user.collections);
    expect(admin.questionsPerCollection).toBeGreaterThan(
      user.questionsPerCollection,
    );
    expect(admin.itemsPerImport).toBeGreaterThan(user.itemsPerImport);
  });

  it('allows an import to fill a whole Collection for both roles', () => {
    for (const limits of Object.values(collectionLimits)) {
      expect(limits.itemsPerImport).toBe(limits.questionsPerCollection);
    }
  });

  it('has the title and field lengths', () => {
    expect(collectionTitleMaxLength).toBe(100);
    expect(collectionFieldMaxLength).toBe(5000);
    expect(importContentMaxLength).toBe(100_000);
  });

  it('returns the limits of the role', () => {
    expect(getCollectionLimits('admin')).toBe(collectionLimits.admin);
    expect(getCollectionLimits('user')).toBe(collectionLimits.user);
  });

  it('gives the stricter User limits to an unknown role', () => {
    expect(getCollectionLimits('')).toBe(collectionLimits.user);
    expect(getCollectionLimits('owner')).toBe(collectionLimits.user);
  });
});
