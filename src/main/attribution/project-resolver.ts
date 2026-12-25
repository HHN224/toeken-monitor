import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { basename, resolve } from 'node:path';
import { promisify } from 'node:util';

import { type IdentityHasher } from '../security/identity-hasher';
import { displayPath as redactPath, isLocalWorkspace, projectLabel } from '../security/privacy';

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

  public constructor(
    private readonly hasher: IdentityHasher,
    private readonly home = homedir(),
  ) {}

  public resolve(workspacePath: string): Promise<WorkspaceAttribution | null> {
    if (!isLocalWorkspace(workspacePath)) return Promise.resolve(null);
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
      const commonDirectory = await runGit(displayPath, [
        'rev-parse',
        '--path-format=absolute',
        '--git-common-dir',
      ]);
      const remote = await runGit(displayPath, ['remote', 'get-url', 'origin']).catch(() => null);
      const safeRemote = remote ? sanitizeGitRemote(remote) : null;
      const commonIdentity = normalizePath(resolve(root, commonDirectory));
      const projectIdentity = safeRemote ? `remote:${safeRemote}` : `git:${commonIdentity}`;
      const projectIdentityHash = this.hasher.hash('project', projectIdentity);

      return {
        projectId: this.hasher.hash('project-id', projectIdentityHash),
        projectIdentityHash,
        projectName: projectLabel(
          safeRemote ? repositoryNameFromRemote(safeRemote) : basename(redactPath(root, this.home)),
        ),
        projectIdentityKind: 'git',
        workspaceId,
        workspacePathHash,
        workspaceDisplayPath: redactPath(displayPath, this.home),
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
        projectName: projectLabel(basename(redactPath(displayPath, this.home))),
        projectIdentityKind: 'directory',
        workspaceId,
        workspacePathHash,
        workspaceDisplayPath: redactPath(displayPath, this.home),
      };
    }
  }
}

async function runGit(cwd: string, arguments_: string[]): Promise<string> {
  const result = await execFileAsync('git', ['-C', cwd, ...arguments_], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    windowsHide: true,
    timeout: 5000,
  });
  const value = result.stdout.trim();
  if (!value) throw new Error('Git returned an empty identity value.');
  return value;
}

function normalizePath(value: string): string {
  return value.replaceAll('\\', '/').toLocaleLowerCase('en-US');
}

export function sanitizeGitRemote(remote: string): string {
  const trimmed = remote
    .trim()
    .replace(/[?#].*$/, '')
    .replace(/\/$/, '')
    .replace(/\.git$/i, '');
  if (/[\r\n\0\\]/.test(trimmed)) return '';
  try {
    const url = new URL(trimmed);
    if (
      !['https:', 'http:', 'ssh:', 'git:'].includes(url.protocol) ||
      !url.hostname ||
      url.pathname === '/'
    )
      return '';
    return `${url.hostname.toLocaleLowerCase('en-US')}${url.pathname}`.replace(/\/$/, '');
  } catch {
    const scp = /^(?:[^@/\s]+@)?([a-z0-9.-]+):\/?([^@:\s]+)$/i.exec(trimmed);
    return scp ? `${scp[1]!.toLowerCase()}/${scp[2]}` : '';
  }
}

function repositoryNameFromRemote(remote: string): string {
  const segments = remote.split('/').filter(Boolean);
  return segments.at(-1) ?? 'Git project';
}
