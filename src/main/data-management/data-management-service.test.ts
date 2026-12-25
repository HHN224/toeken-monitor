import { describe, expect, it } from 'vitest';

import type { WorkspaceAttribution } from '../attribution/project-resolver';
import { SourceRegistry } from '../collectors/source-registry';
import { CursorRepository } from '../database/cursor-repository';
import { openMonitorDatabase } from '../database/connection';
import { UsageRepository } from '../database/usage-repository';
import type { SourceUsageSample } from '../domain/source-usage';
import { knownTokens, notApplicableTokens } from '../domain/token-normalization';
import { PricingService } from '../pricing/pricing-service';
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

  it('clears imported usage and attribution while retaining registrations and cursors', () => {
    const database = openMonitorDatabase(':memory:');
    const registry = new SourceRegistry(database, 'C:/Users/test');
    const custom = registry.addCustomSource({
      label: 'My Agent',
      format: 'generic-jsonl',
      location: '~/logs',
      color: '#5eead4',
    });
    seedUsage(database);
    seedUsage(database, custom.id);
    new PricingService(database).applyCatalog();
    const tables = ['usage_event', 'workspace', 'project', 'observed_model', 'model_mapping'];
    const counts = () =>
      tables.map(
        (table) => database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()?.count,
      );
    expect(counts()).toEqual([2, 1, 1, 1, 1]);
    const cursors = new CursorRepository(database);
    cursors.write('codex', 'source-hash', { offset: 42 });
    cursors.write(custom.id, 'custom-hash', { offset: 17 });

    const result = new DataManagementService(database).deleteImportedUsage();

    expect(result.deletedUsageEvents).toBe(2);
    expect(counts()).toEqual([0, 0, 0, 0, 0]);
    expect(registry.listCustomSources()).toEqual([custom]);
    expect(cursors.read('codex', 'source-hash')).toEqual({ offset: 42 });
    expect(cursors.read(custom.id, 'custom-hash')).toEqual({ offset: 17 });
    database.close();
  });
});

function seedUsage(database: ReturnType<typeof openMonitorDatabase>, client = 'codex'): void {
  const repository = new UsageRepository(database, new IdentityHasher(Buffer.alloc(32, 3)));
  const sample: SourceUsageSample = {
    client,
    sourceLocator: 'synthetic.jsonl',
    sourceRecordId: 'record',
    sourceSessionId: 'session',
    occurredAtUtc: new Date().toISOString(),
    workspacePath: 'C:\\synthetic',
    observedProvider: 'openai',
    observedModel: 'gpt-5.5',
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
