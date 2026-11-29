// A Drizzle database on top of a fake pg client: no connection, it only records the SQL that Drizzle builds
// and answers with the rows the test gives. It checks the SHAPE of the queries (tables, where conditions,
// order inside a transaction), NOT the behaviour on real PostgreSQL (constraints, locking, isolation).
// Not part of the production build (excluded in tsconfig.build.json).
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type { Db } from '../db/client.ts';
import * as schema from '../db/schema.ts';

export interface RecordedQuery {
  text: string;
  params: unknown[];
}

// Rows are arrays in column order (Drizzle reads selects and `returning` in array mode).
// A function can answer per query (return rows) or make one query fail (throw).
export type RowsFor = unknown[][] | ((query: RecordedQuery) => unknown[][]);

export function createRecordingDb(rowsFor: RowsFor = []) {
  const queries: RecordedQuery[] = [];
  const client = {
    query: (config: { text: string } | string, params: unknown[] = []) => {
      const query = { text: typeof config === 'string' ? config : config.text, params };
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
