import { describe, expect, it } from 'vitest';
import { collectionIdOf, toCollectionSlug } from './collectionTopic.ts';

describe('collectionTopic', () => {
  it('turns a Collection id into a slug and back', () => {
    expect(toCollectionSlug('c-1')).toBe('collection:c-1');
    expect(collectionIdOf('collection:c-1')).toBe('c-1');
  });
});
