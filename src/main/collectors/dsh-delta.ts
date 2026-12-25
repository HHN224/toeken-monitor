import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

import type { CollectorIssue, SourceUsageSample } from '../domain/source-usage';
import { type IdentityHasher } from '../security/identity-hasher';
import { decompressSessionLog, parseDshSession } from './dsh';

/**
 * Incremental ingestion for DeepSeek Harness session logs.
 *
 * DSH persists each session as a single append-only `session.jsonl.zstd` file
 * under `~/.dsh/sessions/<project-key>/<session-id>/`. Because the file grows
 * by concatenated frames, a size+mtime signature is a safe change gate: when
 * the file is rewritten (new run) or appended to (same run), the signature
 * changes and we re-read it. The event parser de-duplicates at the record
 * level via `sourceRecordId` (session id + seq) in the usage repository, so
 * re-reading a file that only grew cannot double-count.
 *
 * @module collectors/dsh-delta
 */

export interface DshDirectoryCursor {
  version: 1;
  files: Record<string, string>;
}

export interface DshDelta {
  samples: SourceUsageSample[];
  issues: CollectorIssue[];
  cursor: DshDirectoryCursor;
  scannedFiles: number;
}

export async function collectDshDelta(
  root: string,
  previous: DshDirectoryCursor | null,
  hasher: IdentityHasher,
): Promise<DshDelta> {
  const files = await listSessionLogs(root);
  const samples: SourceUsageSample[] = [];
  const issues: CollectorIssue[] = [];
  const nextFiles: Record<string, string> = {};
  let scannedFiles = 0;

  for (const file of files) {
    const relativePath = relative(root, file).replaceAll('\\', '/');
    const fileKey = hasher.hash('source-file', 'deepseek-harness', relativePath);
    try {
      const signature = await signatureOf(file);
      if (previous?.files[fileKey] === signature) {
        nextFiles[fileKey] = signature;
        continue;
      }

      const buffer = await readFile(file);
      const text = decompressSessionLog(buffer);
      const result = parseDshSession(text, file);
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
        message: 'A DSH session log could not be read; no content was logged.',
      });
    }
  }

  return {
    samples,
    issues,
    cursor: { version: 1, files: nextFiles },
    scannedFiles,
  };
}

async function listSessionLogs(root: string): Promise<string[]> {
  const output: string[] = [];
  const walk = async (directory: string): Promise<void> => {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const location = join(directory, entry.name);
      if (entry.isDirectory()) await walk(location);
      else if (entry.isFile() && extname(entry.name).toLowerCase() === '.zstd')
        output.push(location);
    }
  };
  await walk(root);
  return output.sort();
}

async function signatureOf(file: string): Promise<string> {
  const fileStats = await stat(file);
  return `${fileStats.size}:${Math.trunc(fileStats.mtimeMs)}`;
}
