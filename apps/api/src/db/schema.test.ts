import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { collections, questions } from './schema.ts';

describe('collections table', () => {
  const config = getTableConfig(collections);

  it('is named collections', () => {
    expect(config.name).toBe('collections');
  });

  it('requires an owner, a title and both dates', () => {
    const notNull = Object.fromEntries(
      config.columns.map((column) => [column.name, column.notNull]),
    );
    expect(notNull).toEqual({
      id: true,
      owner_id: true,
      title: true,
      created_at: true,
      updated_at: true,
    });
  });

  it('has a unique index on the owner and the lowercase title', () => {
    const index = config.indexes.find(
      (item) => item.config.name === 'collections_owner_id_lower_title_unique',
    );
    expect(index?.config.unique).toBe(true);
    expect(index?.config.columns).toHaveLength(2);
  });

  it('keeps the owner foreign key without a cascade', () => {
    const [foreignKey] = config.foreignKeys;
    expect(config.foreignKeys).toHaveLength(1);
    expect(foreignKey?.reference().columns.map((c) => c.name)).toEqual([
      'owner_id',
    ]);
    expect(foreignKey?.onDelete).toBe('no action');
  });
});

describe('questions table for private questions', () => {
  const config = getTableConfig(questions);

  it('has a nullable collection_id column', () => {
    const column = config.columns.find((item) => item.name === 'collection_id');
    expect(column?.notNull).toBe(false);
  });

  it('deletes a question with its collection', () => {
    const foreignKey = config.foreignKeys.find((item) =>
      item
        .reference()
        .columns.some((column) => column.name === 'collection_id'),
    );
    expect(foreignKey?.onDelete).toBe('cascade');
    expect(getTableConfig(foreignKey!.reference().foreignTable).name).toBe(
      'collections',
    );
  });

  it('has the checks for private questions and keeps the older ones', () => {
    const names = config.checks.map((check) => check.name).sort();
    expect(names).toEqual([
      'questions_private_has_language_check',
      'questions_private_shape_check',
      'questions_public_has_slug_and_topic_check',
      'questions_visibility_check',
    ]);
  });

  it('has the indexes for a collection and an owner', () => {
    const names = config.indexes.map((index) => index.config.name);
    expect(names).toContain('questions_collection_id_sort_order_idx');
    expect(names).toContain('questions_owner_id_idx');
  });
});
