import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import type { CollectorParseResult } from '../domain/source-usage';
import { notApplicableTokens, observedTokens, unknownTokens } from '../domain/token-normalization';
import { parseJsonLines } from './json-lines';
import { asRecord, stringValue, timestampToIso, tokenValue } from './value';

export async function listAntigravityTranscripts(brainDirectory: string): Promise<string[]> {
  const sessions = await readdir(brainDirectory, { withFileTypes: true });
  const files: string[] = [];
  for (const session of sessions) {
    if (!session.isDirectory()) continue;
    const logs = join(brainDirectory, session.name, '.system_generated', 'logs');
    try {
      const entries = await readdir(logs, { withFileTypes: true });
      const names = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
      const transcript = ['transcript.jsonl', 'transcript_full.jsonl'].find((name) =>
        names.has(name),
      );
      if (transcript) files.push(join(logs, transcript));
    } catch (error) {
      if (asRecord(error)?.code !== 'ENOENT') throw error;
    }
  }
  return files.sort();
}

export function readAntigravityWorkspaces(brainDirectory: string): Map<string, string> {
  const workspaces = new Map<string, string>();
  try {
    const database = new DatabaseSync(join(dirname(brainDirectory), 'conversation_summaries.db'), {
      readOnly: true,
    });
    try {
      const rows = database.prepare(
        'SELECT conversation_id, workspace_uris FROM conversation_summaries',
      );
      for (const row of rows.iterate()) {
        const sessionId = stringValue(row.conversation_id);
        const workspace = parseWorkspaceUri(row.workspace_uris);
        if (sessionId && workspace) workspaces.set(sessionId, workspace);
      }
    } finally {
      database.close();
    }
  } catch {
    // The optional session index can be absent or unavailable while Antigravity is writing it.
  }
  return workspaces;
}

function parseWorkspaceUri(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const uris: unknown = JSON.parse(value);
    if (!Array.isArray(uris) || uris.length !== 1 || typeof uris[0] !== 'string') return null;
    return fileURLToPath(uris[0]);
  } catch {
    return null;
  }
}

export function parseAntigravitySession(
  text: string,
  sourceLocator: string,
  sessionId: string,
  workspacePath: string | null,
): CollectorParseResult {
  const { records, issues } = parseJsonLines(text, sourceLocator);
  const samples: CollectorParseResult['samples'] = [];
  for (const { value, recordNumber } of records) {
    const row = asRecord(value);
    if (row?.type !== 'PLANNER_RESPONSE' && row?.type !== 'CHECKPOINT') continue;

    const input = tokenValue(row.input_tokens);
    const cacheRead = tokenValue(row.cache_read_tokens);
    const output = tokenValue(row.output_tokens);
    if (!(input || cacheRead || output)) continue;

    const step = tokenValue(row.step_index);
    const occurredAtUtc = timestampToIso(row.created_at);
    if (step === null || !occurredAtUtc) {
      issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber,
        message: 'An Antigravity usage record is missing its step index or timestamp.',
      });
      continue;
    }

    samples.push({
      client: 'antigravity',
      sourceLocator,
      sourceRecordId: String(step),
      sourceSessionId: sessionId,
      occurredAtUtc,
      workspacePath,
      observedProvider: null,
      observedModel: stringValue(row.model),
      tokenObservation: {
        input: observedTokens(input),
        inputIncludesCacheRead: false,
        cacheRead: observedTokens(cacheRead),
        cacheWrite: notApplicableTokens(),
        output: observedTokens(output),
        outputIncludesReasoning: true,
        reasoning: unknownTokens(),
        reportedTotal: null,
      },
      allowlistedUsage: {
        input,
        cacheRead,
        cacheWrite: null,
        output,
        reasoning: null,
        reportedTotal: null,
        reportedCost: null,
      },
    });
  }
  return { samples, issues };
}
