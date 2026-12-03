import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type { Db } from '../db/client.ts';
import * as schema from '../db/schema.ts';

export interface RecordedQuery {
  text: string;
  params: unknown[];
}

export type RowsFor = unknown[][] | ((query: RecordedQuery) => unknown[][]);

export function createRecordingDb(rowsFor: RowsFor = []) {
  const queries: RecordedQuery[] = [];
  const client = {
    query: (config: { text: string } | string, params: unknown[] = []) => {
      const query = {
        text: typeof config === 'string' ? config : config.text,
        params,
      };
      queries.push(query);
      try {
        const rows = typeof rowsFor === 'function' ? rowsFor(query) : rowsFor;
        return Promise.resolve({ rows, rowCount: rows.length, fields: [] });
      } catch (error) {
        return Promise.reject(error);
      }
    },
  };
  const db = drizzle(client as unknown as pg.Pool, { schema }) as unknown as Db;
  return { db, queries };
}
