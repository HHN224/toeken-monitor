import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';

import type { AgentClientId, SourceFormat } from '../../shared/contracts';
import type { CollectorIssue, SourceUsageSample } from '../domain/source-usage';
import { type IdentityHasher } from '../security/identity-hasher';
import {
  listAntigravityTranscripts,
  parseAntigravitySession,
  readAntigravityWorkspaces,
} from './antigravity';
import { parseClaudeSession } from './claude';
import { parseCodexSession } from './codex';
import { parseGenericJsonlSession } from './generic-jsonl';
import { parsePiSession } from './pi';

export type JsonDirectoryFormat = Exclude<SourceFormat, 'opencode-sqlite' | 'dsh-zstd'>;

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
  client: AgentClientId,
  root: string,
  previous: JsonDirectoryCursor | null,
  hasher: IdentityHasher,
  format?: JsonDirectoryFormat,
): Promise<JsonDirectoryDelta> {
  const effectiveFormat = format ?? defaultFormatForClient(client);
  const rootStats = await stat(root);
  const isSingleFile = rootStats.isFile();
  const baseDir = isSingleFile ? dirname(root) : root;
  const files = isSingleFile
    ? [root]
    : effectiveFormat === 'antigravity-dir'
      ? await listAntigravityTranscripts(root)
      : await listSessionFiles(root);

  const samples: SourceUsageSample[] = [];
  const issues: CollectorIssue[] = [];
  const nextFiles: Record<string, string> = {};
  let scannedFiles = 0;
  let workspaces: Map<string, string> | undefined;

  for (const file of files) {
    const relativePath = isSingleFile ? basename(file) : relative(baseDir, file);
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
      if (effectiveFormat === 'antigravity-dir') {
        workspaces ??= readAntigravityWorkspaces(root);
        const sessionId = relativePath.slice(0, relativePath.indexOf(sep));
        result = parseAntigravitySession(
          text,
          join(root, sessionId),
          sessionId,
          workspaces.get(sessionId) ?? null,
        );
      } else {
        result = parseFormatFile(client, effectiveFormat, text, file);
      }

      // Ensure custom sources attribute samples to their registered client ID.
      samples.push(
        ...result.samples.map((sample) =>
          sample.client === client ? sample : { ...sample, client },
        ),
      );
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

function defaultFormatForClient(client: AgentClientId): JsonDirectoryFormat {
  if (client === 'antigravity') return 'antigravity-dir';
  if (client === 'pi') return 'pi-jsonl';
  if (client === 'claude-code') return 'claude-jsonl';
  if (client === 'codex') return 'codex-jsonl';
  return 'generic-jsonl';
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

function parseFormatFile(
  client: AgentClientId,
  format: Exclude<JsonDirectoryFormat, 'antigravity-dir'>,
  text: string,
  sourceLocator: string,
) {
  if (format === 'pi-jsonl') return parsePiSession(text, sourceLocator);
  if (format === 'claude-jsonl') return parseClaudeSession(text, sourceLocator);
  if (format === 'codex-jsonl') return parseCodexSession(text, sourceLocator);
  return parseGenericJsonlSession(client, text, sourceLocator);
}
