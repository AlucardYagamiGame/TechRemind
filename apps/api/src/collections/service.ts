import { getCollectionLimits } from '../config/collection-limits.ts';
import { AppError } from '../http/errors.ts';
import type { CollectionRow, CollectionsRepository } from './repository.ts';

export interface CollectionDto {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionSummaryDto {
  id: string;
  title: string;
  questionCount: number;
  translated: { uk: number; en: number };
  createdAt: string;
  updatedAt: string;
}

export interface CollectionsService {
  list(ownerId: string): Promise<CollectionSummaryDto[]>;
  create(ownerId: string, role: string, title: string): Promise<CollectionDto>;
  get(ownerId: string, id: string): Promise<CollectionDto>;
  rename(ownerId: string, id: string, title: string): Promise<CollectionDto>;
  remove(ownerId: string, id: string): Promise<void>;
}

export interface CollectionsServiceOptions {
  repository: CollectionsRepository;
}

function toDto(row: CollectionRow): CollectionDto {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const notFound = () => new AppError('not_found', 'Collection not found');
const titleTaken = () =>
  new AppError('title_taken', 'You already have a Collection with this title');

export function createCollectionsService({
  repository,
}: CollectionsServiceOptions): CollectionsService {
  return {
    async list(ownerId) {
      const rows = await repository.listByOwner(ownerId);
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        questionCount: row.questionCount,
        translated: { uk: row.ukCount, en: row.enCount },
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }));
    },

    async create(ownerId, role, title) {
      const result = await repository.create(
        ownerId,
        title,
        getCollectionLimits(role).collections,
      );
      if (result.status === 'limit_reached')
        throw new AppError('limit_reached', 'Collection limit reached');
      if (result.status === 'title_taken') throw titleTaken();
      return toDto(result.collection);
    },

    async get(ownerId, id) {
      const row = await repository.findByOwner(ownerId, id);
      if (!row) throw notFound();
      return toDto(row);
    },

    async rename(ownerId, id, title) {
      const result = await repository.rename(ownerId, id, title);
      if (result.status === 'not_found') throw notFound();
      if (result.status === 'title_taken') throw titleTaken();
      return toDto(result.collection);
    },

    async remove(ownerId, id) {
      if (!(await repository.delete(ownerId, id))) throw notFound();
    },
  };
}
