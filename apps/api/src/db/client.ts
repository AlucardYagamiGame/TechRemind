import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export function createDb(databaseUrl: string) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 5, // small: Neon free and Render free have few connections and little memory
    connectionTimeoutMillis: 10_000, // fail instead of waiting forever (also covers a waking Neon compute)
    idleTimeoutMillis: 30_000,
  });
  // An idle client can be dropped by the server; without a handler that error would crash the process.
  pool.on('error', (error) => {
    console.error('Unexpected database pool error:', error.message);
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export type Db = ReturnType<typeof createDb>['db'];
