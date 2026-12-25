import { describe, expect, it } from 'vitest';

import { openMonitorDatabase } from './connection';

describe('openMonitorDatabase', () => {
  it('applies migrations idempotently', () => {
    const database = openMonitorDatabase(':memory:');
    const migration = database
      .prepare('SELECT version FROM schema_migration ORDER BY version')
      .all() as Array<{ version: number }>;
    const usageTable = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'usage_event'")
      .get() as { name: string } | undefined;

    expect(migration).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }]);
    expect(usageTable?.name).toBe('usage_event');
    database.close();
  });
});
