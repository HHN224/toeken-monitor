import { statSync } from 'node:fs';
import { join } from 'node:path';

import type { AgentClientId, SourceFormat } from '../../shared/contracts';
import { isLocalWorkspace } from '../security/privacy';
import type { CustomSourceRecord } from './source-registry';

export type SourceKind = 'sqlite' | 'directory' | 'file-or-directory';

export interface DiscoveredSource {
  client: AgentClientId;
  kind: SourceKind;
  format: SourceFormat;
  location: string;
  available: boolean;
}

export function discoverSources(
  homeDirectory: string,
  customSources: readonly CustomSourceRecord[] = [],
): DiscoveredSource[] {
  const candidates: Array<Omit<DiscoveredSource, 'available'>> = [
    {
      client: 'opencode',
      kind: 'sqlite',
      format: 'opencode-sqlite',
      location: join(homeDirectory, '.local', 'share', 'opencode', 'opencode.db'),
    },
    {
      client: 'pi',
      kind: 'directory',
      format: 'pi-jsonl',
      location: join(homeDirectory, '.pi', 'agent', 'sessions'),
    },
    {
      client: 'claude-code',
      kind: 'directory',
      format: 'claude-jsonl',
      location: join(homeDirectory, '.claude', 'projects'),
    },
    {
      client: 'codex',
      kind: 'directory',
      format: 'codex-jsonl',
      location: join(homeDirectory, '.codex', 'sessions'),
    },
    {
      client: 'deepseek-harness',
      kind: 'directory',
      format: 'dsh-zstd',
      location: join(homeDirectory, '.dsh', 'sessions'),
    },
    {
      client: 'antigravity',
      kind: 'directory',
      format: 'antigravity-dir',
      location: join(homeDirectory, '.gemini', 'antigravity', 'brain'),
    },
    ...customSources.map((source) => ({
      client: source.id,
      kind: sourceKindForFormat(source.format),
      format: source.format,
      location: source.location,
    })),
  ];

  return candidates.map((candidate) => {
    if (!isLocalWorkspace(candidate.location)) return { ...candidate, available: false };
    try {
      const stats = statSync(candidate.location);
      const available =
        candidate.kind === 'sqlite'
          ? stats.isFile()
          : candidate.kind === 'file-or-directory'
            ? stats.isFile() || stats.isDirectory()
            : stats.isDirectory();
      return { ...candidate, available };
    } catch {
      // A missing, inaccessible or concurrently removed source must not expose its path.
      return { ...candidate, available: false };
    }
  });
}

function sourceKindForFormat(format: SourceFormat): SourceKind {
  if (format === 'opencode-sqlite') return 'sqlite';
  if (format === 'antigravity-dir' || format === 'dsh-zstd') return 'directory';
  return 'file-or-directory';
}
