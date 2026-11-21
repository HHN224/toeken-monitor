import type { CollectorParseResult, SourceUsageSample } from '../domain/source-usage';
import {
  knownTokens,
  observedTokens,
  unknownTokens,
  type TokenObservation,
} from '../domain/token-normalization';
import { parseJsonLines } from './json-lines';
import { asRecord, finiteNumber, stringValue, timestampToIso, tokenValue } from './value';

export function parsePiSession(text: string, sourceLocator: string): CollectorParseResult {
  const parsed = parseJsonLines(text, sourceLocator);
  const samples: SourceUsageSample[] = [];
  let sessionId = sourceLocator;
  let workspacePath: string | null = null;

  for (const entry of parsed.records) {
    const record = asRecord(entry.value);
    if (!record) continue;

    if (record.type === 'session') {
      sessionId = stringValue(record.id) ?? sessionId;
      workspacePath = stringValue(record.cwd) ?? workspacePath;
      continue;
    }

    const message = asRecord(record.message);
    const usage = asRecord(message?.usage);
    if (record.type !== 'message' || message?.role !== 'assistant' || !usage) continue;

    const occurredAtUtc = timestampToIso(record.timestamp ?? message.timestamp);
    const sourceRecordId = stringValue(record.id) ?? `${sessionId}:${entry.recordNumber}`;
    const input = tokenValue(usage.input);
    const cacheRead = tokenValue(usage.cacheRead);
    const cacheWrite = tokenValue(usage.cacheWrite);
    const output = tokenValue(usage.output);
    const reasoning = tokenValue(usage.reasoning);
    const reportedTotal = tokenValue(usage.totalTokens);

    if (!occurredAtUtc || input === null || output === null || reportedTotal === null) {
      parsed.issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber: entry.recordNumber,
        message: 'A Pi assistant record had incomplete usage metadata.',
      });
      continue;
    }

    const tokenObservation: TokenObservation = {
      input: knownTokens(input),
      inputIncludesCacheRead: false,
      cacheRead: cacheRead === null ? unknownTokens() : knownTokens(cacheRead),
      cacheWrite: cacheWrite === null ? unknownTokens() : knownTokens(cacheWrite),
      output: knownTokens(output),
      outputIncludesReasoning: true,
      reasoning: observedTokens(reasoning),
      reportedTotal,
    };

    const cost = asRecord(usage.cost);
    samples.push({
      client: 'pi',
      sourceLocator,
      sourceRecordId,
      sourceSessionId: sessionId,
      occurredAtUtc,
      workspacePath,
      observedProvider: stringValue(message.provider),
      observedModel: stringValue(message.model),
      tokenObservation,
      allowlistedUsage: {
        input,
        cacheRead,
        cacheWrite,
        output,
        reasoning,
        reportedTotal,
        reportedCost: finiteNumber(cost?.total),
      },
    });
  }

  return { samples, issues: parsed.issues };
}
