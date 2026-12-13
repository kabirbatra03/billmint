import type BetterSqlite3 from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { Database, Statement } from './database';
import * as schema from './schema';

type SyncStatement = { sync?: () => unknown; all: () => unknown; run: () => unknown };

function runStatement(statement: Statement) {
  const query = statement as unknown as SyncStatement;
  if (typeof query.sync === 'function') return query.sync();
  try {
    return query.all();
  } catch (error) {
    if (error instanceof TypeError && /does not return data/.test(error.message)) return query.run();
    throw error;
  }
}

// Gives the local better-sqlite3 database the same async + batch API as D1, so
// Expo API routes, scripts and tests share one code path with the Worker.
export function openSqlite(sqlite: BetterSqlite3.Database): Database {
  const database = drizzle(sqlite, { schema });
  const batch = async (statements: Statement[]) =>
    sqlite.transaction(() => statements.map(runStatement)).immediate();
  return Object.assign(database, { batch }) as unknown as Database;
}

export function migrateSqlite(database: Database, migrationsFolder = 'drizzle') {
  migrate(database as unknown as BetterSQLite3Database<typeof schema>, { migrationsFolder });
}
