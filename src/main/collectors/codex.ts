import type { CollectorParseResult, SourceUsageSample } from '../domain/source-usage';
import {
  knownTokens,
  notApplicableTokens,
  observedTokens,
  type TokenObservation,
} from '../domain/token-normalization';
import { parseJsonLines } from './json-lines';
import { asRecord, stringValue, timestampToIso, tokenValue } from './value';

export function parseCodexSession(text: string, sourceLocator: string): CollectorParseResult {
  const parsed = parseJsonLines(text, sourceLocator);
  const samples: SourceUsageSample[] = [];
  let sessionId = sourceLocator;
  let workspacePath: string | null = null;
  let provider: string | null = null;
  let model: string | null = null;

  for (const entry of parsed.records) {
    const record = asRecord(entry.value);
    const payload = asRecord(record?.payload);
    if (!record || !payload) continue;

    if (record.type === 'session_meta') {
      sessionId = stringValue(payload.id) ?? sessionId;
      workspacePath = stringValue(payload.cwd) ?? workspacePath;
      provider = stringValue(payload.model_provider) ?? provider;
      continue;
    }

    if (record.type === 'turn_context') {
      workspacePath = stringValue(payload.cwd) ?? workspacePath;
      model = stringValue(payload.model) ?? model;
      continue;
    }

    if (record.type !== 'event_msg' || payload.type !== 'token_count') continue;
    const info = asRecord(payload.info);
    const usage = asRecord(info?.last_token_usage);
    if (!usage) continue;

    const occurredAtUtc = timestampToIso(record.timestamp);
    const input = tokenValue(usage.input_tokens);
    const cacheRead = tokenValue(usage.cached_input_tokens);
    const output = tokenValue(usage.output_tokens);
    const reasoning = tokenValue(usage.reasoning_output_tokens);
    const reportedTotal = tokenValue(usage.total_tokens);

    if (!occurredAtUtc || input === null || cacheRead === null || output === null) {
      parsed.issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber: entry.recordNumber,
        message: 'A Codex token-count record had incomplete usage metadata.',
      });
      continue;
    }

    const tokenObservation: TokenObservation = {
      input: knownTokens(input),
      inputIncludesCacheRead: true,
      cacheRead: knownTokens(cacheRead),
      cacheWrite: notApplicableTokens(),
      output: knownTokens(output),
      outputIncludesReasoning: true,
      reasoning: observedTokens(reasoning),
      reportedTotal,
    };

    samples.push({
      client: 'codex',
      sourceLocator,
      sourceRecordId: `${sessionId}:${entry.recordNumber}:${occurredAtUtc}`,
      sourceSessionId: sessionId,
      occurredAtUtc,
      workspacePath,
      observedProvider: provider,
      observedModel: model,
      tokenObservation,
      allowlistedUsage: {
        input,
        cacheRead,
        cacheWrite: null,
        output,
        reasoning,
        reportedTotal,
        reportedCost: null,
      },
    });
  }

  return { samples, issues: parsed.issues };
}
