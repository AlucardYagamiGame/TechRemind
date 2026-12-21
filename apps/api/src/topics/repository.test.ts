import { describe, expect, it } from 'vitest';
import { createRecordingDb } from '../test-support/recording-db.ts';
import { createTopicsRepository } from './repository.ts';

describe('listTopics', () => {
  it('queries the database only on the first call', async () => {
    const { db, queries } = createRecordingDb();
    const repository = createTopicsRepository(db);

    await repository.listTopics();
    await repository.listTopics();

    expect(queries).toHaveLength(1);
  });
});
