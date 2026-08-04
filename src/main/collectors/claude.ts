import type { CollectorParseResult, SourceUsageSample } from '../domain/source-usage';
import {
  knownTokens,
  observedTokens,
  unknownTokens,
  type TokenObservation,
} from '../domain/token-normalization';
import { parseJsonLines } from './json-lines';
import { asRecord, stringValue, timestampToIso, tokenValue } from './value';

export function parseClaudeSession(text: string, sourceLocator: string): CollectorParseResult {
  const parsed = parseJsonLines(text, sourceLocator);
  const samples: SourceUsageSample[] = [];

  for (const entry of parsed.records) {
    const record = asRecord(entry.value);
    const message = asRecord(record?.message);
    const usage = asRecord(message?.usage);
    if (record?.type !== 'assistant' || message?.role !== 'assistant' || !usage) continue;

    const occurredAtUtc = timestampToIso(record.timestamp);
    const sessionId = stringValue(record.sessionId) ?? sourceLocator;
    const sourceRecordId = stringValue(record.uuid) ?? `${sessionId}:${entry.recordNumber}`;
    const input = tokenValue(usage.input_tokens);
    const cacheRead = tokenValue(usage.cache_read_input_tokens);
    const cacheWrite = tokenValue(usage.cache_creation_input_tokens);
    const output = tokenValue(usage.output_tokens);

    if (!occurredAtUtc || input === null || output === null) {
      parsed.issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber: entry.recordNumber,
        message: 'A Claude assistant record had incomplete usage metadata.',
      });
      continue;
    }

    const tokenObservation: TokenObservation = {
      input: knownTokens(input),
      inputIncludesCacheRead: false,
      cacheRead: observedTokens(cacheRead),
      cacheWrite: observedTokens(cacheWrite),
      output: knownTokens(output),
      outputIncludesReasoning: true,
      reasoning: unknownTokens(),
      reportedTotal:
        cacheRead === null || cacheWrite === null ? null : input + cacheRead + cacheWrite + output,
    };

    samples.push({
      client: 'claude-code',
      sourceLocator,
      sourceRecordId,
      sourceSessionId: sessionId,
      occurredAtUtc,
      workspacePath: stringValue(record.cwd),
      observedProvider: null,
      observedModel: stringValue(message.model),
      tokenObservation,
      allowlistedUsage: {
        input,
        cacheRead,
        cacheWrite,
        output,
        reasoning: null,
        reportedTotal: tokenObservation.reportedTotal,
        reportedCost: null,
      },
    });
  }

  return { samples, issues: parsed.issues };
}
