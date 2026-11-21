import { execFile } from 'node:child_process';
import { basename, resolve } from 'node:path';
import { promisify } from 'node:util';

import { type IdentityHasher } from '../security/identity-hasher';

const execFileAsync = promisify(execFile);

export interface WorkspaceAttribution {
  projectId: string;
  projectIdentityHash: string;
  projectName: string;
  projectIdentityKind: 'git' | 'directory';
  workspaceId: string;
  workspacePathHash: string;
  workspaceDisplayPath: string;
}

export class ProjectResolver {
  private readonly cache = new Map<string, Promise<WorkspaceAttribution>>();

  public constructor(private readonly hasher: IdentityHasher) {}

  public resolve(workspacePath: string): Promise<WorkspaceAttribution> {
    const displayPath = resolve(workspacePath);
    const cacheKey = normalizePath(displayPath);
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const resolution = this.resolveUncached(displayPath);
    this.cache.set(cacheKey, resolution);
    void resolution.catch(() => {
      if (this.cache.get(cacheKey) === resolution) this.cache.delete(cacheKey);
    });
    return resolution;
  }

  private async resolveUncached(displayPath: string): Promise<WorkspaceAttribution> {
    const workspacePathHash = this.hasher.hash('workspace-path', normalizePath(displayPath));
    const workspaceId = this.hasher.hash('workspace', workspacePathHash);

    try {
      const root = await runGit(displayPath, ['rev-parse', '--show-toplevel']);
      const commonDirectory = await runGit(displayPath, ['rev-parse', '--git-common-dir']);
      const remote = await runGit(displayPath, ['remote', 'get-url', 'origin']).catch(() => null);
      const safeRemote = remote ? sanitizeGitRemote(remote) : null;
      const commonIdentity = normalizePath(resolve(root, commonDirectory));
      const projectIdentity = safeRemote ? `remote:${safeRemote}` : `git:${commonIdentity}`;
      const projectIdentityHash = this.hasher.hash('project', projectIdentity);

      return {
        projectId: this.hasher.hash('project-id', projectIdentityHash),
        projectIdentityHash,
        projectName: safeRemote ? repositoryNameFromRemote(safeRemote) : basename(root),
        projectIdentityKind: 'git',
        workspaceId,
        workspacePathHash,
        workspaceDisplayPath: displayPath,
      };
    } catch {
      const projectIdentityHash = this.hasher.hash(
        'project',
        'directory',
        normalizePath(displayPath),
      );
      return {
        projectId: this.hasher.hash('project-id', projectIdentityHash),
        projectIdentityHash,
        projectName: basename(displayPath),
        projectIdentityKind: 'directory',
        workspaceId,
        workspacePathHash,
        workspaceDisplayPath: displayPath,
      };
    }
  }
}

async function runGit(cwd: string, arguments_: string[]): Promise<string> {
  const result = await execFileAsync('git', ['-C', cwd, ...arguments_], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  const value = result.stdout.trim();
  if (!value) throw new Error('Git returned an empty identity value.');
  return value;
}

function normalizePath(value: string): string {
  return value.replaceAll('\\', '/').toLocaleLowerCase('en-US');
}

export function sanitizeGitRemote(remote: string): string {
  const trimmed = remote.trim().replace(/\.git$/i, '');
  try {
    const url = new URL(trimmed);
    url.username = '';
    url.password = '';
    return `${url.hostname.toLocaleLowerCase('en-US')}${url.pathname}`.replace(/\/$/, '');
  } catch {
    const scp = trimmed
      .replace(/^[^@/\\]+@/, '')
      .replace(':', '/')
      .replace(/\/$/, '');
    const slash = scp.indexOf('/');
    if (slash === -1) return scp.toLocaleLowerCase('en-US');
    return `${scp.slice(0, slash).toLocaleLowerCase('en-US')}${scp.slice(slash)}`;
  }
}

function repositoryNameFromRemote(remote: string): string {
  const segments = remote.split('/').filter(Boolean);
  return segments.at(-1) ?? 'Git project';
}
