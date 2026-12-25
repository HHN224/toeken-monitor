import { describe, expect, it } from 'vitest';

import type { WorkspaceAttribution } from '../attribution/project-resolver';
import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { IdentityHasher } from '../security/identity-hasher';
import { openMonitorDatabase } from '../database/connection';
import { UsageRepository } from '../database/usage-repository';
import { DashboardQuery, fillMinuteTrend, smoothMinuteTrend } from './dashboard-query';

describe('DashboardQuery', () => {
  it('fills inactive minutes with zero-token points', () => {
    const result = fillMinuteTrend(
      [
        {
          date: '2026-08-05T00:01:00',
          tokens: 120,
          trendTokens: 120,
          tokensByClient: {
            opencode: 0,
            pi: 0,
            'claude-code': 0,
            codex: 120,
            'deepseek-harness': 0,
            antigravity: 0,
          },
          trendTokensByClient: {
            opencode: 0,
            pi: 0,
            'claude-code': 0,
            codex: 120,
            'deepseek-harness': 0,
            antigravity: 0,
          },
          costMicrousd: 30,
        },
      ],
      new Date(2026, 7, 5, 0, 3, 45),
    );

    expect(result.map((point) => point.tokens)).toEqual([0, 120, 0, 0]);
  });

  it('smooths discrete calls into an area-preserving continuous trend', () => {
    const points = Array.from({ length: 31 }, (_, minute) => ({
      date: `2026-08-05T00:${String(minute).padStart(2, '0')}:00`,
      tokens: minute === 15 ? 120 : 0,
      trendTokens: minute === 15 ? 120 : 0,
      tokensByClient: {
        opencode: 0,
        pi: 0,
        'claude-code': 0,
        codex: minute === 15 ? 120 : 0,
        'deepseek-harness': 0,
        antigravity: 0,
      },
      trendTokensByClient: {
        opencode: 0,
        pi: 0,
        'claude-code': 0,
        codex: minute === 15 ? 120 : 0,
        'deepseek-harness': 0,
        antigravity: 0,
      },
      costMicrousd: 0,
    }));

    const result = smoothMinuteTrend(points, 2);
    const center = result[15]!;
    const nearLeft = result[14]!;
    const nearRight = result[16]!;
    const farLeft = result[12]!;

    expect(result.map((point) => point.tokens)).toEqual(points.map((point) => point.tokens));
    expect(center.trendTokens).toBeGreaterThan(nearLeft.trendTokens);
    expect(nearLeft.trendTokens).toBeGreaterThan(farLeft.trendTokens);
    expect(farLeft.trendTokens).toBeGreaterThan(0);
    expect(nearLeft.trendTokens).toBeCloseTo(nearRight.trendTokens, 10);
    expect(result.reduce((sum, point) => sum + point.trendTokens, 0)).toBeCloseTo(120, 8);
    expect(
      result.reduce((sum, point) => sum + (point.trendTokensByClient.codex ?? 0), 0),
    ).toBeCloseTo(120);
  });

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
    repository.insert(
      {
        ...sample,
        client: 'opencode',
        sourceLocator: 'synthetic-opencode.jsonl',
        sourceRecordId: 'record-opencode',
        sourceSessionId: 'session-opencode',
      },
      null,
    );

    const overview = new DashboardQuery(database).overview('today');
    expect(overview.totals.events).toBe(2);
    expect(overview.totals.normalizedTokens).toBe(240);
    expect(overview.totals.apiEquivalentCostMicrousd).toBe(0);
    expect(overview.totals.pricedEvents).toBe(0);
    expect(overview.trendGranularity).toBe('minute');
    expect(overview.trend.some((point) => point.tokens === 240)).toBe(true);
    expect(overview.trend.some((point) => point.trendTokens > 0)).toBe(true);
    expect(overview.trend.some((point) => point.tokensByClient.codex === 120)).toBe(true);
    expect(overview.trend.some((point) => point.tokensByClient.opencode === 120)).toBe(true);
    expect(overview.trend.every((point) => /T\d{2}:\d{2}:00$/.test(point.date))).toBe(true);
    expect(overview.cacheEfficiency.measuredEvents).toBe(2);
    expect(overview.cacheEfficiency.cacheReadTokens).toBe(120);
    expect(overview.cacheEfficiency.uncachedInputTokens).toBe(80);
    expect(overview.cacheEfficiency.byClient).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'codex', cacheReadTokens: 60, uncachedInputTokens: 40 }),
        expect.objectContaining({ id: 'opencode', cacheReadTokens: 60, uncachedInputTokens: 40 }),
      ]),
    );
    expect(overview.cacheEfficiency.byModel).toHaveLength(2);

    const week = new DashboardQuery(database).overview('7d');
    expect(week.trendGranularity).toBe('day');
    expect(week.trend.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.date))).toBe(true);
    database.close();
  });

  it('labels a session with the latest project and model', () => {
    const database = openMonitorDatabase(':memory:');
    const repository = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 2)));
    const base: SourceUsageSample = {
      client: 'codex',
      sourceLocator: 'synthetic.jsonl',
      sourceRecordId: 'early',
      sourceSessionId: 'session',
      occurredAtUtc: '2026-08-01T00:00:00.000Z',
      workspacePath: null,
      observedProvider: 'openai',
      observedModel: 'zebra',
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
    const earlyProject: WorkspaceAttribution = {
      projectId: 'project-early',
      projectIdentityHash: 'project-early-hash',
      projectName: 'Zebra',
      projectIdentityKind: 'directory',
      workspaceId: 'workspace-early',
      workspacePathHash: 'workspace-early-hash',
      workspaceDisplayPath: 'D:/zebra',
    };
    const lateProject: WorkspaceAttribution = {
      projectId: 'project-late',
      projectIdentityHash: 'project-late-hash',
      projectName: 'Alpha',
      projectIdentityKind: 'directory',
      workspaceId: 'workspace-late',
      workspacePathHash: 'workspace-late-hash',
      workspaceDisplayPath: 'D:/alpha',
    };

    repository.insert(base, earlyProject);
    repository.insert(
      {
        ...base,
        sourceRecordId: 'late',
        occurredAtUtc: '2026-08-01T01:00:00.000Z',
        observedModel: 'alpha',
      },
      lateProject,
    );

    const session = new DashboardQuery(database).overview('all').recentSessions[0];
    expect(session).toMatchObject({ project: 'Alpha', model: 'alpha', events: 2, tokens: 240 });
    database.close();
  });
});
