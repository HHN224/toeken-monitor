import { describe, expect, it } from 'vitest';

import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { IdentityHasher } from '../security/identity-hasher';
import { openMonitorDatabase } from '../database/connection';
import { UsageRepository } from '../database/usage-repository';
import { PricingService } from './pricing-service';

describe('PricingService', () => {
  it('maps and prices an exact event-time OpenAI model without double-counting cache', () => {
    const database = openMonitorDatabase(':memory:');
    const usage = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 4)));
    const sample: SourceUsageSample = {
      client: 'codex',
      sourceLocator: 'synthetic.jsonl',
      sourceRecordId: 'record',
      sourceSessionId: 'session',
      occurredAtUtc: '2026-08-01T00:00:00.000Z',
      workspacePath: null,
      observedProvider: 'openai',
      observedModel: 'gpt-5.6-terra',
      tokenObservation: {
        input: knownTokens(1_000_000),
        inputIncludesCacheRead: true,
        cacheRead: knownTokens(800_000),
        cacheWrite: notApplicableTokens(),
        output: knownTokens(100_000),
        outputIncludesReasoning: true,
        reasoning: knownTokens(50_000),
        reportedTotal: 1_100_000,
      },
      allowlistedUsage: {
        input: 1_000_000,
        cacheRead: 800_000,
        cacheWrite: null,
        output: 100_000,
        reasoning: 50_000,
        reportedTotal: 1_100_000,
        reportedCost: null,
      },
    };
    usage.insert(sample, null);

    new PricingService(database).applyCatalog();
    const row = database
      .prepare(
        `SELECT price_status, api_equivalent_cost_microusd
           FROM usage_event`,
      )
      .get() as { price_status: string; api_equivalent_cost_microusd: number };

    expect(row.price_status).toBe('priced');
    expect(row.api_equivalent_cost_microusd).toBe(3_650_000);
    database.close();
  });

  it('keeps unverified models explicitly unpriced', () => {
    const database = openMonitorDatabase(':memory:');
    const usage = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 4)));
    usage.insert(
      {
        client: 'pi',
        sourceLocator: 'synthetic.jsonl',
        sourceRecordId: 'record',
        sourceSessionId: 'session',
        occurredAtUtc: '2026-08-01T00:00:00.000Z',
        workspacePath: null,
        observedProvider: 'unknown-gateway',
        observedModel: 'not-a-real-model',
        tokenObservation: {
          input: knownTokens(10),
          inputIncludesCacheRead: false,
          cacheRead: knownTokens(0),
          cacheWrite: knownTokens(0),
          output: knownTokens(10),
          outputIncludesReasoning: true,
          reasoning: knownTokens(0),
          reportedTotal: 20,
        },
        allowlistedUsage: {
          input: 10,
          cacheRead: 0,
          cacheWrite: 0,
          output: 10,
          reasoning: 0,
          reportedTotal: 20,
          reportedCost: null,
        },
      },
      null,
    );

    new PricingService(database).applyCatalog();
    expect(database.prepare('SELECT price_status FROM usage_event').get()).toEqual({
      price_status: 'unknown_model',
    });
    database.close();
  });

  it('prices a DeepSeek Harness observed model with a provider-prefixed model id', () => {
    const database = openMonitorDatabase(':memory:');
    const usage = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 4)));
    usage.insert(
      {
        client: 'deepseek-harness',
        sourceLocator: 'synthetic.jsonl.zstd',
        sourceRecordId: 'record',
        sourceSessionId: 'session',
        occurredAtUtc: '2026-08-20T10:00:00.000Z',
        workspacePath: null,
        observedProvider: 'deepseek-official',
        observedModel: 'deepseek/deepseek-v4-pro',
        tokenObservation: {
          input: knownTokens(1_000_000),
          inputIncludesCacheRead: false,
          cacheRead: knownTokens(900_000),
          cacheWrite: notApplicableTokens(),
          output: knownTokens(200_000),
          outputIncludesReasoning: true,
          reasoning: knownTokens(50_000),
          reportedTotal: 2_100_000,
        },
        allowlistedUsage: {
          input: 1_000_000,
          cacheRead: 900_000,
          cacheWrite: null,
          output: 200_000,
          reasoning: 50_000,
          reportedTotal: 2_100_000,
          reportedCost: null,
        },
      },
      null,
    );

    new PricingService(database).applyCatalog();
    const row = database
      .prepare(`SELECT price_status, api_equivalent_cost_microusd FROM usage_event`)
      .get() as { price_status: string; api_equivalent_cost_microusd: number };

    expect(row.price_status).toBe('priced');
    // cost = 1,000,000*$0.66/M + 900,000*$0.022/M + 200,000*$1.98/M, in micro-USD
    expect(row.api_equivalent_cost_microusd).toBe(1_075_800);
    database.close();
  });

  it('prices a DSH commandcode model whose id is provider-prefixed, ignoring the gateway label', () => {
    const database = openMonitorDatabase(':memory:');
    const usage = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 4)));
    usage.insert(
      {
        client: 'deepseek-harness',
        sourceLocator: 'synthetic.jsonl.zstd',
        sourceRecordId: 'record-cmd',
        sourceSessionId: 'session-cmd',
        occurredAtUtc: '2026-08-20T10:00:00.000Z',
        workspacePath: null,
        observedProvider: 'commandcode',
        observedModel: 'deepseek/deepseek-v4-flash',
        tokenObservation: {
          input: knownTokens(100_000),
          inputIncludesCacheRead: false,
          cacheRead: knownTokens(0),
          cacheWrite: notApplicableTokens(),
          output: knownTokens(20_000),
          outputIncludesReasoning: true,
          reasoning: knownTokens(5_000),
          reportedTotal: 120_000,
        },
        allowlistedUsage: {
          input: 100_000,
          cacheRead: 0,
          cacheWrite: null,
          output: 20_000,
          reasoning: 5_000,
          reportedTotal: 120_000,
          reportedCost: null,
        },
      },
      null,
    );

    new PricingService(database).applyCatalog();
    const row = database
      .prepare(`SELECT price_status, api_equivalent_cost_microusd FROM usage_event`)
      .get() as { price_status: string; api_equivalent_cost_microusd: number };

    expect(row.price_status).toBe('priced');
    // 100,000*$0.22/M + 20,000*$0.66/M = $0.022 + $0.0132 = $0.0352 => 35,200 micro-USD
    expect(row.api_equivalent_cost_microusd).toBe(35_200);
    database.close();
  });

  it('does not price a model id that only shares a catalog model suffix', () => {
    const database = openMonitorDatabase(':memory:');
    const usage = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 4)));
    usage.insert(
      {
        client: 'deepseek-harness',
        sourceLocator: 'synthetic.jsonl.zstd',
        sourceRecordId: 'record-lookalike',
        sourceSessionId: 'session-lookalike',
        occurredAtUtc: '2026-08-20T10:00:00.000Z',
        workspacePath: null,
        observedProvider: 'deepseek',
        observedModel: 'deepseek/not-deepseek-v4-pro',
        tokenObservation: {
          input: knownTokens(100),
          inputIncludesCacheRead: false,
          cacheRead: knownTokens(0),
          cacheWrite: notApplicableTokens(),
          output: knownTokens(20),
          outputIncludesReasoning: true,
          reasoning: knownTokens(0),
          reportedTotal: 120,
        },
        allowlistedUsage: {
          input: 100,
          cacheRead: 0,
          cacheWrite: null,
          output: 20,
          reasoning: 0,
          reportedTotal: 120,
          reportedCost: null,
        },
      },
      null,
    );

    new PricingService(database).applyCatalog();
    expect(database.prepare('SELECT price_status FROM usage_event').get()).toEqual({
      price_status: 'unknown_model',
    });
    database.close();
  });
});
