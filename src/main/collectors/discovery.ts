import { statSync } from 'node:fs';
import { join } from 'node:path';

import type { AgentClientId } from '../../shared/contracts';

export type SourceKind = 'sqlite' | 'directory';

export interface DiscoveredSource {
  client: AgentClientId;
  kind: SourceKind;
  location: string;
  available: boolean;
}

export function discoverSources(homeDirectory: string): DiscoveredSource[] {
  const candidates: Array<Omit<DiscoveredSource, 'available'>> = [
    {
      client: 'opencode',
      kind: 'sqlite',
      location: join(homeDirectory, '.local', 'share', 'opencode', 'opencode.db'),
    },
    {
      client: 'pi',
      kind: 'directory',
      location: join(homeDirectory, '.pi', 'agent', 'sessions'),
    },
    {
      client: 'claude-code',
      kind: 'directory',
      location: join(homeDirectory, '.claude', 'projects'),
    },
    {
      client: 'codex',
      kind: 'directory',
      location: join(homeDirectory, '.codex', 'sessions'),
    },
    {
      client: 'deepseek-harness',
      kind: 'directory',
      location: join(homeDirectory, '.dsh', 'sessions'),
    },
    {
      client: 'antigravity',
      kind: 'directory',
      location: join(homeDirectory, '.gemini', 'antigravity', 'brain'),
    },
  ];

  return candidates.map((candidate) => {
    try {
      const stats = statSync(candidate.location);
      const available = candidate.kind === 'sqlite' ? stats.isFile() : stats.isDirectory();
      return { ...candidate, available };
    } catch {
      // A missing, inaccessible or concurrently removed source must not expose its path.
      return { ...candidate, available: false };
    }
  });
}
