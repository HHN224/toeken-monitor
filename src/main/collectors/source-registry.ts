import type { DatabaseSync } from 'node:sqlite';

import {
  builtinClients,
  type AddCustomSourceInput,
  type AgentClientId,
  type ClientDescriptor,
  type CollectorStatus,
  type SourceFormat,
} from '../../shared/contracts';
import { displayPath, isLocalWorkspace } from '../security/privacy';
import { discoverSources } from './discovery';

export interface CustomSourceRecord {
  id: AgentClientId;
  label: string;
  color: string;
  format: SourceFormat;
  location: string;
  createdAt: string;
  updatedAt: string;
}

export class SourceRegistry {
  public constructor(
    private readonly database: DatabaseSync,
    private readonly homeDirectory: string,
  ) {}

  public listCustomSources(): CustomSourceRecord[] {
    return this.database
      .prepare(
        `SELECT id, label, color, format, location, created_at, updated_at
           FROM custom_source
          ORDER BY created_at ASC, id ASC`,
      )
      .all()
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: String(value.id),
          label: String(value.label),
          color: String(value.color),
          format: value.format as SourceFormat,
          location: String(value.location),
          createdAt: String(value.created_at),
          updatedAt: String(value.updated_at),
        };
      });
  }

  public listAllClients(customSources = this.listCustomSources()): ClientDescriptor[] {
    const custom: ClientDescriptor[] = customSources.map((source) => ({
      id: source.id,
      label: source.label,
      color: source.color,
      format: source.format,
      builtin: false,
      displayLocation: displayPath(source.location, this.homeDirectory),
    }));
    return [...builtinClients, ...custom];
  }

  public snapshot(): { clients: ClientDescriptor[]; collectors: CollectorStatus[] } {
    const customSources = this.listCustomSources();
    const clients = this.listAllClients(customSources);
    const rows = this.database
      .prepare(
        `SELECT client AS id, availability, last_successful_sync_at AS lastSuccessfulSyncAt, message
         FROM collector_state`,
      )
      .all() as CollectorStatus[];
    const stored = new Map(rows.map((row) => [row.id, row]));

    // A registration can appear before the first refresh has written its status.
    const available = new Set(
      clients.some(({ id }) => !stored.has(id))
        ? discoverSources(this.homeDirectory, customSources)
            .filter((source) => source.available)
            .map((source) => source.client)
        : [],
    );
    const collectors = clients.map(
      ({ id }): CollectorStatus =>
        stored.get(id) ?? {
          id,
          availability: available.has(id) ? 'available' : 'missing',
          lastSuccessfulSyncAt: null,
          message: available.has(id) ? 'Ready for first import.' : 'Local source was not found.',
        },
    );
    return { clients, collectors };
  }

  public addCustomSource(input: AddCustomSourceInput): CustomSourceRecord {
    const expandedLocation = expandHome(input.location.trim(), this.homeDirectory);
    if (!isLocalWorkspace(expandedLocation)) {
      throw new Error('Only local file or folder paths are allowed for agent sources.');
    }

    const id = this.allocateId(input.label);
    const now = new Date().toISOString();
    this.database
      .prepare(
        `INSERT INTO custom_source (id, label, color, format, location, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.label.trim(), input.color, input.format, expandedLocation, now, now);

    return {
      id,
      label: input.label.trim(),
      color: input.color,
      format: input.format,
      location: expandedLocation,
      createdAt: now,
      updatedAt: now,
    };
  }

  public removeCustomSource(id: AgentClientId): boolean {
    if (builtinClients.some((client) => client.id === id)) {
      throw new Error('Built-in agent sources cannot be removed.');
    }
    this.database.exec('BEGIN IMMEDIATE;');
    try {
      const deleted = this.database.prepare('DELETE FROM custom_source WHERE id = ?').run(id);
      this.database.prepare('DELETE FROM collector_state WHERE client = ?').run(id);
      this.database.prepare('DELETE FROM ingestion_cursor WHERE client = ?').run(id);
      this.database.exec('COMMIT;');
      return Number(deleted.changes) > 0;
    } catch (error) {
      this.database.exec('ROLLBACK;');
      throw error;
    }
  }

  private allocateId(label: string): AgentClientId {
    const existing = new Set<string>([
      ...builtinClients.map((client) => client.id),
      ...this.listCustomSources().map((source) => source.id),
    ]);
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36);
    const base = slug ? `custom-${slug}` : 'custom-agent';
    if (!existing.has(base)) return base;
    for (let suffix = 2; suffix < 1000; suffix += 1) {
      const candidate = `${base}-${suffix}`;
      if (!existing.has(candidate)) return candidate;
    }
    return `custom-${Date.now()}`;
  }
}

function expandHome(value: string, homeDirectory: string): string {
  if (value === '~') return homeDirectory;
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return `${homeDirectory.replace(/[\\/]+$/, '')}${value.slice(1)}`;
  }
  return value;
}
