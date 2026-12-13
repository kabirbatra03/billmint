import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { productVariants } from './schema';
import type * as schema from './schema';

// Both clients (local better-sqlite3 and Cloudflare D1) are used through D1's
// async API. Multi-statement writes go through `runBatch`, which D1 runs as one
// atomic, serialized transaction; interactive transactions are not available.
export type Database = DrizzleD1Database<typeof schema>;
export type Statement = BatchItem<'sqlite'>;

// D1 allows at most 100 bound parameters per statement.
export const MAX_BOUND_PARAMETERS = 100;

export function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
  return chunks;
}

export function insertRows<T extends SQLiteTable>(database: Database, table: T, rows: T['$inferInsert'][]): Statement[] {
  const size = Math.max(1, Math.floor(MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(table)).length));
  return chunk(rows, size).map((part) => database.insert(table).values(part as never) as unknown as Statement);
}

// Aborts the surrounding batch unless `condition` still holds when the batch
// runs, so values read before the batch cannot be overwritten by a racing write.
export function guard(database: Database, condition: SQL): Statement {
  return database.select({
    ok: sql<number>`case when ${condition} then 1 else json('billmint_conflict:' || coalesce(${condition}, 'null')) end`,
  }).from(sql`(select 1)`);
}

// Guards stock writes: the variant's stored metadata (which holds stockQty)
// must still be exactly what was read.
export function variantUnchanged(database: Database, id: string, metadata: Record<string, unknown> | null) {
  return guard(database, sql`(select ${productVariants.metadata} from ${productVariants}
    where ${productVariants.id} = ${id}) is ${metadata === null ? null : JSON.stringify(metadata)}`);
}

export async function runBatch(database: Database, statements: Statement[]) {
  if (!statements.length) return [];
  return database.batch(statements as [Statement, ...Statement[]]);
}

function isWriteConflict(error: unknown) {
  for (let cause = error, depth = 0; cause instanceof Error && depth < 5; cause = cause.cause, depth++) {
    if (/malformed JSON|UNIQUE constraint failed/.test(cause.message)) return true;
  }
  return false;
}

// Re-runs a read-validate-batch write when a guard or unique index rejected it
// because another request changed the same rows first.
export async function retryOnConflict(attempt: () => Promise<Response>, attempts = 5) {
  for (let tries = 1; ; tries++) {
    try {
      return await attempt();
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      if (tries >= attempts) {
        return Response.json({ error: 'This shop changed while saving. Try again.' }, { status: 409 });
      }
    }
  }
}
