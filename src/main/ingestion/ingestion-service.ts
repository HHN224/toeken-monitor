import type { DatabaseSync } from 'node:sqlite';

import type { AgentClientId, CollectorStatus } from '../../shared/contracts';
import { ProjectResolver } from '../attribution/project-resolver';
import { discoverSources } from '../collectors/discovery';
import { collectDshDelta, type DshDirectoryCursor } from '../collectors/dsh-delta';
import {
  collectJsonDirectoryDelta,
  type JsonDirectoryCursor,
} from '../collectors/json-directory-delta';
import { collectOpenCodeDelta, type OpenCodeCursor } from '../collectors/opencode-delta';
import { SourceRegistry } from '../collectors/source-registry';
import { CursorRepository } from '../database/cursor-repository';
import { UsageRepository } from '../database/usage-repository';
import type { SourceUsageSample } from '../domain/source-usage';
import { type IdentityHasher } from '../security/identity-hasher';

export interface RefreshResult {
  collectors: CollectorStatus[];
  insertedEvents: number;
  issues: number;
}

export class IngestionService {
  private readonly cursors: CursorRepository;
  private readonly usage: UsageRepository;
  private readonly projects: ProjectResolver;
  private readonly sources: SourceRegistry;
  private activeRefresh: Promise<RefreshResult> | null = null;

  public constructor(
    private readonly database: DatabaseSync,
    private readonly homeDirectory: string,
    private readonly hasher: IdentityHasher,
  ) {
    this.cursors = new CursorRepository(database);
    this.usage = new UsageRepository(database, hasher);
    this.projects = new ProjectResolver(hasher, homeDirectory);
    this.sources = new SourceRegistry(database, homeDirectory);
  }

  public refresh(): Promise<RefreshResult> {
    if (this.activeRefresh) return this.activeRefresh;
    this.activeRefresh = this.runRefresh().finally(() => {
      this.activeRefresh = null;
    });
    return this.activeRefresh;
  }

  private async runRefresh(): Promise<RefreshResult> {
    const collectors: CollectorStatus[] = [];
    let insertedEvents = 0;
    let issueCount = 0;

    const customSources = this.sources.listCustomSources();
    for (const source of discoverSources(this.homeDirectory, customSources)) {
      const locationHash = this.hasher.hash('source-location', source.client, source.location);
      if (!source.available) {
        const status = this.status(source.client, 'missing', null, 'Local source was not found.');
        this.writeCollectorStatus(status, locationHash);
        collectors.push(status);
        continue;
      }

      try {
        let samples: SourceUsageSample[];
        let issues: number;
        if (source.format === 'opencode-sqlite') {
          const previous = this.cursors.read<OpenCodeCursor>(source.client, locationHash);
          const delta = collectOpenCodeDelta(source.location, previous);
          samples = delta.samples.map((sample) =>
            sample.client === source.client ? sample : { ...sample, client: source.client },
          );
          issues = delta.issues.length;
          insertedEvents += await this.persistSamples(samples);
          this.cursors.write(source.client, locationHash, delta.cursor);
        } else if (source.format === 'dsh-zstd') {
          const previous = this.cursors.read<DshDirectoryCursor>(source.client, locationHash);
          const delta = await collectDshDelta(source.location, previous, this.hasher);
          samples = delta.samples.map((sample) =>
            sample.client === source.client ? sample : { ...sample, client: source.client },
          );
          issues = delta.issues.length;
          insertedEvents += await this.persistSamples(samples);
          this.cursors.write(source.client, locationHash, delta.cursor);
        } else {
          const previous = this.cursors.read<JsonDirectoryCursor>(source.client, locationHash);
          const delta = await collectJsonDirectoryDelta(
            source.client,
            source.location,
            previous,
            this.hasher,
            source.format,
          );
          samples = delta.samples;
          issues = delta.issues.length;
          insertedEvents += await this.persistSamples(samples);
          this.cursors.write(source.client, locationHash, delta.cursor);
        }

        issueCount += issues;
        const status = this.status(
          source.client,
          'available',
          new Date().toISOString(),
          issues === 0 ? null : `${issues} source records need attention.`,
        );
        this.writeCollectorStatus(status, locationHash);
        collectors.push(status);
      } catch {
        const status = this.status(
          source.client,
          'error',
          null,
          'Collector refresh failed; source content was not logged.',
        );
        this.writeCollectorStatus(status, locationHash);
        collectors.push(status);
        issueCount += 1;
      }
    }

    return { collectors, insertedEvents, issues: issueCount };
  }

  private async persistSamples(samples: SourceUsageSample[]): Promise<number> {
    const resolved = [];
    for (const sample of samples) {
      const attribution = sample.workspacePath
        ? await this.projects.resolve(sample.workspacePath)
        : null;
      resolved.push({ sample, attribution });
    }

    let inserted = 0;
    this.database.exec('BEGIN IMMEDIATE;');
    try {
      for (const { sample, attribution } of resolved) {
        if (this.usage.insert(sample, attribution)) inserted += 1;
      }
      this.database.exec('COMMIT;');
      return inserted;
    } catch (error) {
      this.database.exec('ROLLBACK;');
      throw error;
    }
  }

  private status(
    id: AgentClientId,
    availability: CollectorStatus['availability'],
    lastSuccessfulSyncAt: string | null,
    message: string | null,
  ): CollectorStatus {
    return { id, availability, lastSuccessfulSyncAt, message };
  }

  private writeCollectorStatus(status: CollectorStatus, sourceLocationHash: string): void {
    this.database
      .prepare(
        `INSERT INTO collector_state (
           client, availability, source_location_hash, last_successful_sync_at, message, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (client) DO UPDATE SET
           availability = excluded.availability,
           source_location_hash = excluded.source_location_hash,
           last_successful_sync_at = COALESCE(excluded.last_successful_sync_at, collector_state.last_successful_sync_at),
           message = excluded.message,
           updated_at = excluded.updated_at`,
      )
      .run(
        status.id,
        status.availability,
        sourceLocationHash,
        status.lastSuccessfulSyncAt,
        status.message,
        new Date().toISOString(),
      );
  }
}
