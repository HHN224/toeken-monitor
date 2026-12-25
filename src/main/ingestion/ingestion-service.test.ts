import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';

import { afterEach, describe, expect, it } from 'vitest';

import { IngestionService } from '../ingestion/ingestion-service';
import { PricingService } from '../pricing/pricing-service';
import { DashboardQuery } from '../dashboard/dashboard-query';
import { openMonitorDatabase } from '../database/connection';
import { IdentityHasher } from '../security/identity-hasher';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function makeSessionLog(input: number, output: number): string {
  return [
    JSON.stringify({
      type: 'session',
      version: 0,
      id: 'session-integration',
      createdAt: 1788317440002,
      cwd: 'C:\\project space\\Usage Monitor',
      delegationDepth: 0,
    }),
    JSON.stringify({
      type: 'assistant/message',
      seq: 1,
      time: 1788317500000,
      data: {
        turn: 1,
        step: 1,
        message: {
          role: 'assistant',
          source: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
        },
        usage: { inputTokens: input, outputTokens: output, cacheReadTokens: 0, reasoningTokens: 5 },
      },
    }),
    '',
  ].join('\n');
}

describe('DeepSeek Harness end-to-end ingestion', () => {
  it('discovers, parses, normalizes, prices, and reports a DSH session in the dashboard', async () => {
    const home = await mkdtemp(join(tmpdir(), 'um-home-'));
    tempDirs.push(home);
    await mkdir(join(home, '.dsh', 'sessions', 'p', 'session-integration'), { recursive: true });
    await mkdir(join(home, 'app'), { recursive: true });
    await writeFile(
      join(home, '.dsh', 'sessions', 'p', 'session-integration', 'session.jsonl.zstd'),
      zstdCompressSync(Buffer.from(makeSessionLog(1_000_000, 200_000), 'utf8')),
    );

    const database = openMonitorDatabase(join(home, 'app', 'usage-monitor.db'));
    const hasher = new IdentityHasher(Buffer.alloc(32, 5));
    const ingestion = new IngestionService(database, home, hasher);

    const result = await ingestion.refresh();
    const dsh = result.collectors.find((c) => c.id === 'deepseek-harness');
    expect(dsh?.availability).toBe('available');
    expect(result.insertedEvents).toBeGreaterThan(0);

    new PricingService(database).applyCatalog();

    const overview = new DashboardQuery(database).overview('all');
    expect(overview.byClient.some((row) => row.id === 'deepseek-harness' && row.tokens > 0)).toBe(
      true,
    );
    expect(overview.totals.pricedEvents).toBeGreaterThan(0);

    const event = database
      .prepare(`SELECT client, price_status, normalized_total_tokens FROM usage_event`)
      .get() as { client: string; price_status: string; normalized_total_tokens: number };
    expect(event.client).toBe('deepseek-harness');
    expect(event.price_status).toBe('priced');
    expect(event.normalized_total_tokens).toBe(1_200_000);

    database.close();
  });

  it('is idempotent across repeated refreshes', async () => {
    const home = await mkdtemp(join(tmpdir(), 'um-home2-'));
    tempDirs.push(home);
    await mkdir(join(home, '.dsh', 'sessions', 'p', 'session-integration'), { recursive: true });
    await mkdir(join(home, 'app'), { recursive: true });
    await writeFile(
      join(home, '.dsh', 'sessions', 'p', 'session-integration', 'session.jsonl.zstd'),
      zstdCompressSync(Buffer.from(makeSessionLog(100, 20), 'utf8')),
    );

    const database = openMonitorDatabase(join(home, 'app', 'usage-monitor.db'));
    const hasher = new IdentityHasher(Buffer.alloc(32, 6));
    const ingestion = new IngestionService(database, home, hasher);

    const first = await ingestion.refresh();
    const second = await ingestion.refresh();
    expect(second.insertedEvents).toBe(0);
    expect(first.insertedEvents).toBeGreaterThan(0);

    database.close();
  });
});
