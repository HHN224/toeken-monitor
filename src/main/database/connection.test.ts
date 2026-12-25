import { describe, expect, it } from 'vitest';

import { openMonitorDatabase } from './connection';

describe('openMonitorDatabase', () => {
  it('applies migrations idempotently', () => {
    const database = openMonitorDatabase(':memory:');
    const migration = database
      .prepare('SELECT version FROM schema_migration ORDER BY version')
      .all() as Array<{ version: number }>;
    const table = database.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    );

    expect(migration).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
      { version: 4 },
      { version: 5 },
    ]);
    expect(table.get('usage_event')).toEqual({ name: 'usage_event' });
    expect(table.get('custom_source')).toEqual({ name: 'custom_source' });
    database.close();
  });
});
