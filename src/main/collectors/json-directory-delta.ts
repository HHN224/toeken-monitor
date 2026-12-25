import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';

import type { AgentClientId } from '../../shared/contracts';
import type { CollectorIssue, SourceUsageSample } from '../domain/source-usage';
import { type IdentityHasher } from '../security/identity-hasher';
import {
  listAntigravityTranscripts,
  parseAntigravitySession,
  readAntigravityWorkspaces,
} from './antigravity';
import { parseClaudeSession } from './claude';
import { parseCodexSession } from './codex';
import { parsePiSession } from './pi';

type JsonDirectoryClient = Exclude<AgentClientId, 'opencode' | 'deepseek-harness'>;

export interface JsonDirectoryCursor {
  version: 1;
  files: Record<string, string>;
}

export interface JsonDirectoryDelta {
  samples: SourceUsageSample[];
  issues: CollectorIssue[];
  cursor: JsonDirectoryCursor;
  scannedFiles: number;
}

export async function collectJsonDirectoryDelta(
  client: JsonDirectoryClient,
  root: string,
  previous: JsonDirectoryCursor | null,
  hasher: IdentityHasher,
): Promise<JsonDirectoryDelta> {
  const files =
    client === 'antigravity'
      ? await listAntigravityTranscripts(root)
      : await listSessionFiles(root);
  const samples: SourceUsageSample[] = [];
  const issues: CollectorIssue[] = [];
  const nextFiles: Record<string, string> = {};
  let scannedFiles = 0;
  let workspaces: Map<string, string> | undefined;

  for (const file of files) {
    const relativePath = relative(root, file);
    const fileKey = hasher.hash('source-file', client, relativePath.replaceAll('\\', '/'));
    try {
      const fileStats = await stat(file);
      const signature = `${fileStats.size}:${Math.trunc(fileStats.mtimeMs)}`;
      if (previous?.files[fileKey] === signature) {
        nextFiles[fileKey] = signature;
        continue;
      }

      const text = await readFile(file, 'utf8');
      let result;
      if (client === 'antigravity') {
        workspaces ??= readAntigravityWorkspaces(root);
        const sessionId = relativePath.slice(0, relativePath.indexOf(sep));
        // Both transcript variants represent the same session and steps.
        result = parseAntigravitySession(
          text,
          join(root, sessionId),
          sessionId,
          workspaces.get(sessionId) ?? null,
        );
      } else {
        result = parseClientFile(client, text, file);
      }
      samples.push(...result.samples);
      issues.push(...result.issues);
      nextFiles[fileKey] = signature;
      scannedFiles += 1;
    } catch {
      const oldSignature = previous?.files[fileKey];
      if (oldSignature) nextFiles[fileKey] = oldSignature;
      issues.push({
        code: 'read_error',
        sourceLocator: file,
        recordNumber: null,
        message: 'A session file could not be read; no content was logged.',
      });
    }
  }

  return { samples, issues, cursor: { version: 1, files: nextFiles }, scannedFiles };
}

async function listSessionFiles(root: string): Promise<string[]> {
  const output: string[] = [];
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const location = join(root, entry.name);
    if (entry.isDirectory()) output.push(...(await listSessionFiles(location)));
    else if (
      entry.isFile() &&
      ['.json', '.jsonl', '.ndjson'].includes(extname(entry.name).toLowerCase())
    ) {
      output.push(location);
    }
  }
  return output.sort();
}

function parseClientFile(
  client: Exclude<JsonDirectoryClient, 'antigravity'>,
  text: string,
  sourceLocator: string,
) {
  if (client === 'pi') return parsePiSession(text, sourceLocator);
  if (client === 'claude-code') return parseClaudeSession(text, sourceLocator);
  return parseCodexSession(text, sourceLocator);
}
