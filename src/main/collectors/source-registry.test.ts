import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { agentClientIds } from '../../shared/contracts';
import { DashboardQuery } from '../dashboard/dashboard-query';
import { openMonitorDatabase } from '../database/connection';
import { IngestionService } from '../ingestion/ingestion-service';
import { IdentityHasher } from '../security/identity-hasher';
import { SourceRegistry } from './source-registry';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('SourceRegistry & extensible ingestion', () => {
  it('keeps built-ins first and shows unsynced and missing sources in registry order', async () => {
    const root = await mkdtemp(join(tmpdir(), 'usage-monitor-order-'));
    tempDirs.push(root);
    const db = openMonitorDatabase(':memory:');
    const registry = new SourceRegistry(db, root);
    const query = new DashboardQuery(db, registry);
    const input = { format: 'generic-jsonl', color: '#5eead4' } as const;
    const first = registry.addCustomSource({ ...input, label: 'Zulu', location: '~/missing' });
    db.prepare("UPDATE custom_source SET created_at = '2020-01-01' WHERE id = ?").run(first.id);
    await new IngestionService(db, root, new IdentityHasher(Buffer.alloc(32, 7))).refresh();
    const next = registry.addCustomSource({ ...input, label: 'Alpha', location: '~/new.jsonl' });
    await writeFile(join(root, 'new.jsonl'), '');

    const overview = query.overview('all');
    expect(overview.collectors.map(({ id }) => id)).toEqual([...agentClientIds, first.id, next.id]);
    expect(overview.collectors.slice(-2)).toEqual([
      {
        id: first.id,
        availability: 'missing',
        lastSuccessfulSyncAt: null,
        message: 'Local source was not found.',
      },
      {
        id: next.id,
        availability: 'available',
        lastSuccessfulSyncAt: null,
        message: 'Ready for first import.',
      },
    ]);
    expect(overview.clients?.at(-1)?.displayLocation).toBe('~/new.jsonl');
    expect(JSON.stringify(overview)).not.toContain(root);
    db.close();
  });

  it('registers a custom agent source, ingests its generic JSONL logs, and rejects UNC paths', async () => {
    const root = await mkdtemp(join(tmpdir(), 'usage-monitor-custom-'));
    tempDirs.push(root);
    const db = openMonitorDatabase(join(root, 'monitor.db'));
    const hasher = new IdentityHasher(Buffer.alloc(32, 7));
    const registry = new SourceRegistry(db, root);

    expect(() =>
      registry.addCustomSource({
        label: 'Remote Share',
        format: 'generic-jsonl',
        location: '\\\\fileserver\\share\\logs',
        color: '#5eead4',
      }),
    ).toThrow(/local/i);

    const logFile = join(root, 'cursor-session.jsonl');
    await writeFile(
      logFile,
      `${JSON.stringify({
        session_id: 'cur-1',
        timestamp: new Date().toISOString(),
        model: 'gpt-5.6',
        provider: 'openai',
        usage: { input_tokens: 500, cache_read_input_tokens: 1500, output_tokens: 300 },
      })}\n`,
      'utf8',
    );

    const created = registry.addCustomSource({
      label: 'Cursor IDE',
      format: 'generic-jsonl',
      location: logFile,
      color: '#5eead4',
    });
    expect(created.id).toBe('custom-cursor-ide');

    const ingestion = new IngestionService(db, root, hasher);
    const refresh = await ingestion.refresh();
    expect(refresh.insertedEvents).toBe(1);

    const overview = new DashboardQuery(db, registry).overview('all');
    expect(overview.clients?.some((c) => c.id === 'custom-cursor-ide' && !c.builtin)).toBe(true);
    expect(overview.byClient.some((c) => c.id === 'custom-cursor-ide' && c.tokens === 2300)).toBe(
      true,
    );

    expect(registry.removeCustomSource(created.id)).toBe(true);
    expect(registry.listCustomSources()).toHaveLength(0);
    const removed = new DashboardQuery(db, registry).overview('all');
    expect(removed.collectors.map(({ id }) => id)).toEqual(agentClientIds);
    expect(removed.byClient).toEqual(overview.byClient);
    expect(
      db.prepare('SELECT * FROM ingestion_cursor WHERE client = ?').get(created.id),
    ).toBeUndefined();
    db.close();
  });
});
