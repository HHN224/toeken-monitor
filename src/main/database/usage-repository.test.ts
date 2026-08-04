import { describe, expect, it } from 'vitest';

import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { IdentityHasher } from '../security/identity-hasher';
import { openMonitorDatabase } from './connection';
import { UsageRepository } from './usage-repository';

const sample: SourceUsageSample = {
  client: 'codex',
  sourceLocator: 'synthetic-codex.jsonl',
  sourceRecordId: 'record-1',
  sourceSessionId: 'session-1',
  occurredAtUtc: '2026-08-01T00:00:00.000Z',
  workspacePath: null,
  observedProvider: 'openai',
  observedModel: 'gpt-test',
  tokenObservation: {
    input: knownTokens(100),
    inputIncludesCacheRead: true,
    cacheRead: knownTokens(60),
    cacheWrite: notApplicableTokens(),
    output: knownTokens(20),
    outputIncludesReasoning: true,
    reasoning: knownTokens(10),
    reportedTotal: 120,
  },
  allowlistedUsage: {
    input: 100,
    cacheRead: 60,
    cacheWrite: null,
    output: 20,
    reasoning: 10,
    reportedTotal: 120,
    reportedCost: null,
  },
};

describe('UsageRepository', () => {
  it('inserts a source record idempotently and stores only allowlisted usage', () => {
    const database = openMonitorDatabase(':memory:');
    const repository = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 7)));

    expect(repository.insert(sample, null)).toBe(true);
    expect(repository.insert(sample, null)).toBe(false);

    const row = database
      .prepare(
        `SELECT normalized_total_tokens, normalization_status, allowlisted_usage_json
           FROM usage_event`,
      )
      .get() as {
      normalized_total_tokens: number;
      normalization_status: string;
      allowlisted_usage_json: string;
    };
    expect(row.normalized_total_tokens).toBe(120);
    expect(row.normalization_status).toBe('complete');
    expect(JSON.parse(row.allowlisted_usage_json)).toEqual(sample.allowlistedUsage);
    expect(database.prepare('SELECT COUNT(*) AS count FROM usage_event').get()).toEqual({
      count: 1,
    });
    database.close();
  });
});
