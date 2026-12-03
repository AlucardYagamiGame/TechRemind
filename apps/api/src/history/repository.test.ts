import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createHistoryRepository } from './repository.ts';

describe('history repository', () => {
  it('lists only the rows of the User, newest first', async () => {
    const { db, queries } = createRecordingDb();

    await createHistoryRepository(db).list('user-1');

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /where "training_sessions"\."user_id" = \$1 order by "training_sessions"\."finished_at" desc/,
    );
    expect(params).toEqual(['user-1']);
  });

  it('deletes one row only when it belongs to the User', async () => {
    const { db, queries } = createRecordingDb([['entry-1']]);

    const deleted = await createHistoryRepository(db).deleteOne(
      'user-1',
      'entry-1',
    );

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /delete from "training_sessions" where \("training_sessions"\."user_id" = \$1 and "training_sessions"\."id" = \$2\)/,
    );
    expect(params).toEqual(['user-1', 'entry-1']);
    expect(deleted).toBe(true);
  });

  it('deletes expired rows of the User only', async () => {
    const { db, queries } = createRecordingDb();

    await createHistoryRepository(db).deleteOlderThan(
      'user-1',
      new Date('2026-11-03T00:00:00.000Z'),
    );

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"user_id" = \$1 and "training_sessions"\."finished_at" < \$2/,
    );
    expect(params).toEqual(['user-1', '2026-11-03T00:00:00.000Z']);
  });
});
