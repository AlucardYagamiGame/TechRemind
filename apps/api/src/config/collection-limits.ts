export type CollectionRole = 'user' | 'admin';

export interface CollectionLimits {
  collections: number;
  questionsPerCollection: number;
  itemsPerImport: number;
}

export const collectionLimits: Record<CollectionRole, CollectionLimits> = {
  user: { collections: 20, questionsPerCollection: 100, itemsPerImport: 100 },
  admin: { collections: 50, questionsPerCollection: 200, itemsPerImport: 200 },
};

export const collectionTitleMaxLength = 100;

export const collectionFieldMaxLength = 5000;

export const importContentMaxLength = 100_000;

export const aiCleanContentMaxLength = 30_000;

export const translateMaxCharacters = 100_000;

export function getCollectionLimits(role: string): CollectionLimits {
  return role === 'admin' ? collectionLimits.admin : collectionLimits.user;
}
