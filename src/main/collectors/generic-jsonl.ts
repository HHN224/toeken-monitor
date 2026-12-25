import type { AgentClientId } from '../../shared/contracts';
import type { CollectorParseResult, SourceUsageSample } from '../domain/source-usage';
import {
  knownTokens,
  observedTokens,
  unknownTokens,
  type TokenObservation,
} from '../domain/token-normalization';
import { parseJsonLines } from './json-lines';
import { asRecord, stringValue, timestampToIso, tokenValue } from './value';

/**
 * Privacy-safe universal JSONL usage parser for user-registered Agent Clients.
 * Extracts only allowlisted metadata (timestamp, model/provider, session id, cwd, token counts).
 * Discards prompts, assistant replies, code, and tool outputs.
 */
export function parseGenericJsonlSession(
  client: AgentClientId,
  text: string,
  sourceLocator: string,
): CollectorParseResult {
  const parsed = parseJsonLines(text, sourceLocator);
  const samples: SourceUsageSample[] = [];
  let sessionId = sourceLocator;
  const sessions = new Map<
    string,
    Pick<SourceUsageSample, 'workspacePath' | 'observedModel' | 'observedProvider'>
  >();

  for (const entry of parsed.records) {
    const record = asRecord(entry.value);
    if (!record) continue;

    sessionId =
      stringValue(record.session_id) ??
      stringValue(record.sessionId) ??
      stringValue(asRecord(record.session)?.id) ??
      sessionId;
    const previous = sessions.get(sessionId);
    const workspacePath =
      stringValue(record.cwd) ??
      stringValue(record.workspace) ??
      stringValue(record.workspacePath) ??
      previous?.workspacePath ??
      null;

    const message = asRecord(record.message);
    const payload = asRecord(record.payload);
    const observedModel =
      stringValue(record.model) ??
      stringValue(message?.model) ??
      stringValue(payload?.model) ??
      previous?.observedModel ??
      null;
    const observedProvider =
      stringValue(record.provider) ??
      stringValue(message?.provider) ??
      stringValue(payload?.provider) ??
      previous?.observedProvider ??
      null;
    const metadata = { workspacePath, observedModel, observedProvider };
    sessions.set(sessionId, metadata);

    const usage =
      asRecord(record.usage) ??
      asRecord(message?.usage) ??
      asRecord(payload?.usage) ??
      asRecord(record.tokens) ??
      asRecord(message?.tokens);
    if (!usage) continue;

    const occurredAtUtc =
      timestampToIso(record.timestamp) ??
      timestampToIso(record.occurred_at) ??
      timestampToIso(record.created_at) ??
      timestampToIso(record.time) ??
      timestampToIso(message?.timestamp);
    if (!occurredAtUtc) continue;

    const cacheRead =
      tokenValue(usage.cache_read_input_tokens) ??
      tokenValue(usage.cache_read_tokens) ??
      tokenValue(usage.cached_input_tokens) ??
      tokenValue(usage.cached_tokens) ??
      tokenValue(usage.cacheReadTokens) ??
      tokenValue(usage.cacheRead) ??
      tokenValue(asRecord(usage.prompt_tokens_details)?.cached_tokens) ??
      tokenValue(asRecord(usage.input_tokens_details)?.cached_tokens);

    const cacheWrite =
      tokenValue(usage.cache_creation_input_tokens) ??
      tokenValue(usage.cache_write_tokens) ??
      tokenValue(usage.cacheWriteTokens) ??
      tokenValue(usage.cacheWrite);

    const rawInput =
      tokenValue(usage.uncached_input_tokens) ??
      tokenValue(usage.input_tokens) ??
      tokenValue(usage.prompt_tokens) ??
      tokenValue(usage.inputTokens) ??
      tokenValue(usage.input);

    const inputIncludesCacheRead =
      usage.uncached_input_tokens === undefined &&
      rawInput !== null &&
      cacheRead !== null &&
      (usage.prompt_tokens !== undefined ||
        asRecord(usage.prompt_tokens_details)?.cached_tokens !== undefined ||
        asRecord(usage.input_tokens_details)?.cached_tokens !== undefined);

    const output =
      tokenValue(usage.output_tokens) ??
      tokenValue(usage.completion_tokens) ??
      tokenValue(usage.outputTokens) ??
      tokenValue(usage.output);

    const reasoning =
      tokenValue(usage.reasoning_output_tokens) ??
      tokenValue(usage.reasoning_tokens) ??
      tokenValue(usage.reasoningTokens) ??
      tokenValue(asRecord(usage.completion_tokens_details)?.reasoning_tokens) ??
      tokenValue(asRecord(usage.output_tokens_details)?.reasoning_tokens);

    const reportedTotal =
      tokenValue(usage.total_tokens) ?? tokenValue(usage.totalTokens) ?? tokenValue(usage.total);

    if (rawInput === null || output === null) {
      parsed.issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber: entry.recordNumber,
        message: 'A custom agent record had incomplete usage metadata.',
      });
      continue;
    }

    const tokenObservation: TokenObservation = {
      input: knownTokens(rawInput),
      inputIncludesCacheRead,
      cacheRead: cacheRead === null ? knownTokens(0) : observedTokens(cacheRead),
      cacheWrite: cacheWrite === null ? knownTokens(0) : observedTokens(cacheWrite),
      output: knownTokens(output),
      outputIncludesReasoning: true,
      reasoning: reasoning === null ? unknownTokens() : observedTokens(reasoning),
      reportedTotal,
    };

    // Event IDs may be unique only within a session. A numeric fallback cannot
    // collide with a string ID that happens to match the line number.
    const eventId = stringValue(record.id) ?? stringValue(message?.id) ?? entry.recordNumber;

    samples.push({
      client,
      sourceLocator,
      sourceRecordId: JSON.stringify([sessionId, eventId]),
      sourceSessionId: sessionId,
      occurredAtUtc,
      ...metadata,
      tokenObservation,
      allowlistedUsage: {
        input: rawInput,
        cacheRead,
        cacheWrite,
        output,
        reasoning,
        reportedTotal,
        reportedCost: null,
      },
    });
  }

  return { samples, issues: parsed.issues };
}
