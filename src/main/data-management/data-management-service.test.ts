import { describe, expect, it } from 'vitest';

import type { WorkspaceAttribution } from '../attribution/project-resolver';
import { CursorRepository } from '../database/cursor-repository';
import { openMonitorDatabase } from '../database/connection';
import { UsageRepository } from '../database/usage-repository';
import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { IdentityHasher } from '../security/identity-hasher';
import { DataManagementService } from './data-management-service';

describe('DataManagementService', () => {
  it('exports allowlisted event metadata and escapes spreadsheet formulas', () => {
    const database = openMonitorDatabase(':memory:');
    seedUsage(database);

    const result = new DataManagementService(database).exportCsv('all');

    expect(result.rows).toBe(1);
    expect(result.contents).toContain('occurred_at_utc,client,project,workspace');
    expect(result.contents).toContain("'=unsafe-project");
    expect(result.contents).toContain('codex');
    expect(result.contents).not.toContain('private prompt text');
    database.close();
  });

  it('deletes archived usage while retaining ingestion cursors', () => {
    const database = openMonitorDatabase(':memory:');
    seedUsage(database);
    new CursorRepository(database).write('codex', 'source-hash', { offset: 42 });

    const result = new DataManagementService(database).deleteImportedUsage();

    expect(result.deletedUsageEvents).toBe(1);
    expect(database.prepare('SELECT COUNT(*) AS count FROM usage_event').get()).toMatchObject({
      count: 0,
    });
    expect(new CursorRepository(database).read('codex', 'source-hash')).toEqual({ offset: 42 });
    database.close();
  });
});

function seedUsage(database: ReturnType<typeof openMonitorDatabase>): void {
  const repository = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 3)));
  const sample: SourceUsageSample = {
    client: 'codex',
    sourceLocator: 'synthetic.jsonl',
    sourceRecordId: 'record',
    sourceSessionId: 'session',
    occurredAtUtc: new Date().toISOString(),
    workspacePath: 'C:\\synthetic',
    observedProvider: 'openai',
    observedModel: 'gpt-test',
    tokenObservation: {
      input: knownTokens(100),
      inputIncludesCacheRead: true,
      cacheRead: knownTokens(50),
      cacheWrite: notApplicableTokens(),
      output: knownTokens(20),
      outputIncludesReasoning: true,
      reasoning: knownTokens(5),
      reportedTotal: 120,
    },
    allowlistedUsage: {
      input: 100,
      cacheRead: 50,
      cacheWrite: null,
      output: 20,
      reasoning: 5,
      reportedTotal: 120,
      reportedCost: null,
    },
  };
  const attribution: WorkspaceAttribution = {
    projectId: 'project-id',
    projectIdentityHash: 'project-hash',
    projectName: '=unsafe-project',
    projectIdentityKind: 'directory',
    workspaceId: 'workspace-id',
    workspacePathHash: 'workspace-hash',
    workspaceDisplayPath: 'C:\\synthetic',
  };
  repository.insert(sample, attribution);
}
