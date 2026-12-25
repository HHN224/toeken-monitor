import { DatabaseSync } from 'node:sqlite';

import { displayPath, modelLabel, projectLabel } from '../security/privacy';
import { migrations } from './schema';

export function openMonitorDatabase(path: string): DatabaseSync {
  const database = new DatabaseSync(path, { timeout: 2500 });
  database.exec('PRAGMA journal_mode = WAL;');
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('PRAGMA busy_timeout = 2500;');
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migration (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    ) STRICT;
  `);
  database.function('private_path', (path) => displayPath(String(path)));
  database.function('private_project', (name) => projectLabel(String(name)));
  database.function('private_model', (name) => modelLabel(name as string | null));
  applyMigrations(database);
  return database;
}

function applyMigrations(database: DatabaseSync): void {
  const rows = database.prepare('SELECT version FROM schema_migration').all() as Array<{
    version: number;
  }>;
  const applied = new Set(rows.map((row) => row.version));

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;

    database.exec('BEGIN IMMEDIATE;');
    try {
      database.exec(migration.sql);
      database
        .prepare('INSERT INTO schema_migration (version, applied_at) VALUES (?, ?)')
        .run(migration.version, new Date().toISOString());
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  }
}
