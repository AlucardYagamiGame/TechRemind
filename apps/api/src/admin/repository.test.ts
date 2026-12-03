import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createAdminRepository } from './repository.ts';

describe('admin repository', () => {
  it('counts verified accounts with role user without the test user', async () => {
    const { db, queries } = createRecordingDb([[3]]);

    const total = await createAdminRepository(db).countUsers('t@example.com');

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"role" = \$1 and "users"\."email_verified_at" is not null and "users"\."email" <> \$2/,
    );
    expect(params).toEqual(['user', 't@example.com']);
    expect(total).toBe(3);
  });

  it('counts each User once per active Topic, most popular first', async () => {
    const { db, queries } = createRecordingDb();

    await createAdminRepository(db).listTopicPopularity(undefined);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toContain('count(distinct "users"."id")');
    expect(text).toContain('where "topics"."retired_at" is null');
    expect(text).toMatch(
      /order by count\(distinct "users"\."id"\) desc, "topics"\."sort_order" asc/,
    );
    expect(text).not.toContain('<>');
    expect(params).toEqual(['public', 'user']);
  });
});
