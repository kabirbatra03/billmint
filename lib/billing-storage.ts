import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

let db: SQLiteDatabase | undefined;

function database() {
  if (!db) {
    const connection = openDatabaseSync('billmint-offline.db');
    connection.execSync('CREATE TABLE IF NOT EXISTS storage (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    db = connection;
  }
  return db;
}

export function readBillingValue(key: string) {
  return database().getFirstSync<{ value: string }>('SELECT value FROM storage WHERE key = ?', key)?.value ?? null;
}

export function writeBillingValue(key: string, value: string | null) {
  if (value === null) database().runSync('DELETE FROM storage WHERE key = ?', key);
  else database().runSync('INSERT OR REPLACE INTO storage VALUES (?, ?)', key, value);
}

export async function withBillingLock<T>(_key: string, action: () => T | Promise<T>) {
  return await action();
}

export function subscribeBillingStorage(_key: string, _listener: () => void) {
  return () => {};
}
