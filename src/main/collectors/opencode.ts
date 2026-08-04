import { DatabaseSync } from 'node:sqlite';

import type { CollectorIssue, SourceUsageSample } from '../domain/source-usage';
import { knownTokens, observedTokens, type TokenObservation } from '../domain/token-normalization';
import { asRecord, finiteNumber, stringValue, timestampToIso, tokenValue } from './value';

export interface OpenCodeMessageRow {
  data: string;
  directory: string | null;
  id: string;
  session_id: string;
  time_created: number;
}

export function parseOpenCodeMessageRow(
  row: OpenCodeMessageRow,
  sourceLocator: string,
): SourceUsageSample | null {
  let data: unknown;
  try {
    data = JSON.parse(row.data) as unknown;
  } catch {
    return null;
  }

  const message = asRecord(data);
  const tokens = asRecord(message?.tokens);
  if (!message || !tokens || message.role !== 'assistant') return null;

  const cache = asRecord(tokens.cache);
  const time = asRecord(message.time);
  const model = asRecord(message.model);
  const path = asRecord(message.path);
  const input = tokenValue(tokens.input);
  const cacheRead = tokenValue(cache?.read);
  const cacheWrite = tokenValue(cache?.write);
  const output = tokenValue(tokens.output);
  const reasoning = tokenValue(tokens.reasoning);
  const reportedTotal = tokenValue(tokens.total);
  const occurredAtUtc = timestampToIso(time?.completed ?? time?.created ?? row.time_created);
  if (!occurredAtUtc || input === null || output === null) return null;

  const tokenObservation: TokenObservation = {
    input: knownTokens(input),
    inputIncludesCacheRead: false,
    cacheRead: observedTokens(cacheRead),
    cacheWrite: observedTokens(cacheWrite),
    output: knownTokens(output),
    outputIncludesReasoning: false,
    reasoning: observedTokens(reasoning),
    reportedTotal,
  };

  return {
    client: 'opencode',
    sourceLocator,
    sourceRecordId: row.id,
    sourceSessionId: row.session_id,
    occurredAtUtc,
    workspacePath: stringValue(path?.cwd) ?? row.directory,
    observedProvider: stringValue(message.providerID) ?? stringValue(model?.providerID),
    observedModel: stringValue(message.modelID) ?? stringValue(model?.modelID),
    tokenObservation,
    allowlistedUsage: {
      input,
      cacheRead,
      cacheWrite,
      output,
      reasoning,
      reportedTotal,
      reportedCost: finiteNumber(message.cost),
    },
  };
}

export function readOpenCodeUsage(sourceLocator: string): {
  samples: SourceUsageSample[];
  issues: CollectorIssue[];
} {
  const db = new DatabaseSync(sourceLocator, { readOnly: true, timeout: 1000 });
  try {
    const rows = db
      .prepare(
        `SELECT message.id,
                message.session_id,
                message.time_created,
                message.data,
                session.directory
           FROM message
           JOIN session ON session.id = message.session_id
          WHERE json_type(message.data, '$.tokens') = 'object'
          ORDER BY message.time_created, message.id`,
      )
      .all() as unknown as OpenCodeMessageRow[];

    const samples: SourceUsageSample[] = [];
    const issues: CollectorIssue[] = [];
    rows.forEach((row, index) => {
      const sample = parseOpenCodeMessageRow(row, sourceLocator);
      if (sample) samples.push(sample);
      else {
        issues.push({
          code: 'invalid_usage',
          sourceLocator,
          recordNumber: index + 1,
          message: 'An OpenCode message had unsupported usage metadata.',
        });
      }
    });

    return { samples, issues };
  } finally {
    db.close();
  }
}
