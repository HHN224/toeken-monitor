import { describe, expect, it } from 'vitest';

import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { IdentityHasher } from '../security/identity-hasher';
import { openMonitorDatabase } from '../database/connection';
import { UsageRepository } from '../database/usage-repository';
import { DashboardQuery } from './dashboard-query';

describe('DashboardQuery', () => {
  it('returns zeroed totals for a fresh empty database', () => {
    const database = openMonitorDatabase(':memory:');

    const overview = new DashboardQuery(database).overview('today');

    expect(overview.totals.events).toBe(0);
    expect(overview.totals.normalizedEvents).toBe(0);
    expect(overview.totals.pricedEvents).toBe(0);
    database.close();
  });

  it('returns validated aggregates without inventing unknown cost', () => {
    const database = openMonitorDatabase(':memory:');
    const repository = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 2)));
    const sample: SourceUsageSample = {
      client: 'codex',
      sourceLocator: 'synthetic.jsonl',
      sourceRecordId: 'record',
      sourceSessionId: 'session',
      occurredAtUtc: new Date().toISOString(),
      workspacePath: null,
      observedProvider: 'unknown',
      observedModel: 'model',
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
    repository.insert(sample, null);

    const overview = new DashboardQuery(database).overview('today');
    expect(overview.totals.events).toBe(1);
    expect(overview.totals.normalizedTokens).toBe(120);
    expect(overview.totals.apiEquivalentCostMicrousd).toBe(0);
    expect(overview.totals.pricedEvents).toBe(0);
    database.close();
  });
});
