import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

import { expect, it } from 'vitest';

import { DashboardOverviewSchema } from '../../shared/dashboard';
import { DashboardQuery } from '../dashboard/dashboard-query';
import { openMonitorDatabase } from '../database/connection';
import { migrations } from '../database/schema';
import { PricingService } from '../pricing/pricing-service';
import { IdentityHasher } from '../security/identity-hasher';
import { IngestionService } from './ingestion-service';

it('imports Antigravity usage on upgrade and deduplicates changes to the session transcript', async () => {
  const home = await mkdtemp(join(tmpdir(), 'usage-monitor-agy-'));
  try {
    const root = join(home, '.gemini', 'antigravity');
    const logs = join(root, 'brain', 'conversation-1', '.system_generated', 'logs');
    const workspace = join(home, 'Project With Spaces');
    await mkdir(logs, { recursive: true });
    await mkdir(workspace);

    const sourceIndex = new DatabaseSync(join(root, 'conversation_summaries.db'));
    try {
      sourceIndex.exec(
        'CREATE TABLE conversation_summaries (conversation_id TEXT, workspace_uris TEXT)',
      );
      sourceIndex
        .prepare('INSERT INTO conversation_summaries VALUES (?, ?)')
        .run('conversation-1', JSON.stringify([pathToFileURL(workspace).href]));
    } finally {
      sourceIndex.close();
    }

    const response = {
      type: 'PLANNER_RESPONSE',
      step_index: 2,
      created_at: '2026-12-12T10:00:00Z',
      model: 'gemini-4-neon-high',
      input_tokens: 100,
      cache_read_tokens: 900,
      output_tokens: 40,
      content: 'private response',
      thinking: 'private reasoning',
    };
    const checkpoint = {
      type: 'CHECKPOINT',
      step_index: 3,
      created_at: '2026-12-12T10:00:10Z',
      input_tokens: 20,
      cache_read_tokens: 200,
      output_tokens: 10,
    };
    await writeFile(join(logs, 'transcript_full.jsonl'), JSON.stringify(response) + '\n');
    await writeFile(join(logs, 'other.jsonl'), JSON.stringify({ ...response, step_index: 9 }));

    const databasePath = join(home, 'usage-monitor.db');
    createVersionTwoDatabase(databasePath);
    const database = openMonitorDatabase(databasePath);
    try {
      const ingestion = new IngestionService(
        database,
        home,
        new IdentityHasher(Buffer.alloc(32, 7)),
      );
      const first = await ingestion.refresh();
      expect(first.collectors).toContainEqual(
        expect.objectContaining({
          id: 'antigravity',
          availability: 'available',
        }),
      );
      expect(first.insertedEvents).toBe(1);

      await writeFile(
        join(logs, 'transcript.jsonl'),
        [response, checkpoint].map((row) => JSON.stringify(row)).join('\n'),
      );
      expect((await ingestion.refresh()).insertedEvents).toBe(1);
      expect((await ingestion.refresh()).insertedEvents).toBe(0);

      new PricingService(database).applyCatalog();
      const overview = DashboardOverviewSchema.parse(new DashboardQuery(database).overview('all'));
      expect(overview.byClient).toContainEqual(
        expect.objectContaining({
          id: 'antigravity',
          tokens: 1_270,
          events: 2,
          pricedEvents: 1,
          costMicrousd: 1_035,
        }),
      );
      expect(overview.trend.some((point) => point.tokensByClient.antigravity === 1_270)).toBe(true);
      expect(overview.recentSessions).toContainEqual(
        expect.objectContaining({
          client: 'antigravity',
          project: 'Project With Spaces',
        }),
      );
      const stored = database
        .prepare(
          'SELECT allowlisted_usage_json FROM usage_event WHERE client = ? AND output_tokens = 40',
        )
        .get('antigravity');
      expect(stored?.allowlisted_usage_json).toBe(
        '{"input":100,"cacheRead":900,"cacheWrite":null,"output":40,"reasoning":null,"reportedTotal":null,"reportedCost":null}',
      );
      expect(database.prepare("SELECT id FROM usage_event WHERE client = 'codex'").get()?.id).toBe(
        'old-event',
      );
      expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    } finally {
      database.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

function createVersionTwoDatabase(path: string): void {
  const database = new DatabaseSync(path);
  try {
    database.exec(`
      CREATE TABLE schema_migration (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL) STRICT;
      INSERT INTO schema_migration VALUES (1, 'old'), (2, 'old');
    `);
    for (const migration of migrations.filter(({ version }) => version <= 2)) {
      database.exec(migration.sql);
    }
    database.exec(`
      INSERT INTO usage_event (
        id, source_fingerprint, client, source_session_hash, occurred_at_utc,
        uncached_input_status, cache_read_status, cache_write_status, output_status,
        reasoning_output_status, normalization_status, allowlisted_usage_json, price_status, inserted_at
      ) VALUES (
        'old-event', 'old-fingerprint', 'codex', 'old-session', '2026-12-12T09:00:00.000Z',
        'unknown', 'unknown', 'unknown', 'unknown',
        'unknown', 'partial', '{}', 'partial_usage', '2026-12-12T09:00:00.000Z'
      );
    `);
  } finally {
    database.close();
  }
}
