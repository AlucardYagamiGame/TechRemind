const prefix = 'collection:';

export const toCollectionSlug = (id: string) => `${prefix}${id}`;

export const collectionIdOf = (slug: string): string | null =>
  slug.startsWith(prefix) ? slug.slice(prefix.length) : null;
