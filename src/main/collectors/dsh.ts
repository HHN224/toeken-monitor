import { zstdDecompressSync } from 'node:zlib';

import type {
  CollectorIssue,
  CollectorParseResult,
  SourceUsageSample,
} from '../domain/source-usage';
import { knownTokens, observedTokens, type TokenObservation } from '../domain/token-normalization';
import { asRecord, stringValue, timestampToIso, tokenValue } from './value';

/**
 * DeepSeek Harness (DSH) writes each session as `session.jsonl.zstd` — a
 * concatenated stream of independently decodable, checksummed Zstandard
 * frames. The first frame holds one `type: 'session'` header line; every later
 * frame holds a batch of JSONL session events. This module scans the frame
 * boundaries (exactly as `dsh-session-persistence-jsonl` does), decompresses
 * each frame, and hands the recovered plaintext to the event parser.
 *
 * @module collectors/dsh
 */

const ZSTD_MAGIC = 0xfd2fb528; // 0xFD2FB528 little-endian on the wire.

interface FrameRange {
  start: number;
  end: number;
}

/**
 * Locate every structurally complete Zstandard frame in a session artifact.
 * Mirrors DSH's own `scanZstdFrames` boundary logic so a torn final frame (a
 * crash mid-append) never aborts the whole collector: we simply ignore the
 * incomplete tail.
 */
export function scanZstdFrames(buffer: Buffer): FrameRange[] {
  const frames: FrameRange[] = [];
  let offset = 0;
  while (offset < buffer.length) {
    if (buffer.length - offset < 4) break;
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) break;
    const start = offset;
    offset += 4;
    if (offset === buffer.length) break;

    const descriptor = buffer.readUInt8(offset);
    offset += 1;
    if ((descriptor & 24) !== 0) break;

    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 32) !== 0;
    const checksum = (descriptor & 4) !== 0;
    const dictionaryFlag = descriptor & 3;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag;
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    if (buffer.length - offset < remainingHeaderBytes) break;
    offset += remainingHeaderBytes;

    for (;;) {
      if (buffer.length - offset < 3) return frames;
      const blockHeader = buffer.readUIntLE(offset, 3);
      offset += 3;
      const lastBlock = (blockHeader & 1) !== 0;
      const blockType = (blockHeader >>> 1) & 3;
      const blockSize = blockHeader >>> 3;
      if (blockType === 3) return frames;
      const payloadBytes = blockType === 1 ? 1 : blockSize;
      if (buffer.length - offset < payloadBytes) return frames;
      offset += payloadBytes;
      if (lastBlock) break;
    }

    if (checksum) {
      if (buffer.length - offset < 4) break;
      offset += 4;
    }
    frames.push({ start, end: offset });
  }
  return frames;
}

/** Decompress a complete DSH session artifact to its concatenated JSONL text. */
export function decompressSessionLog(buffer: Buffer): string {
  let text = '';
  for (const frame of scanZstdFrames(buffer)) {
    try {
      text += zstdDecompressSync(buffer.subarray(frame.start, frame.end)).toString('utf8');
    } catch {
      // A frame that fails to decode is corrupt; keep the rest of the log.
    }
  }
  return text;
}

interface DshSessionContext {
  sessionId: string;
  workspacePath: string | null;
}

/**
 * Read the leading `type: 'session'` line, which carries the immutable session
 * identity facts (id, cwd) every usage event inherits. Only the first line is
 * the header; if it is missing or malformed the source is still parseable but
 * defaults to the source locator and no workspace.
 */
function readHeader(text: string, sourceLocator: string): DshSessionContext {
  const firstLine = text.split(/\r?\n/, 1)[0];
  if (!firstLine) return { sessionId: sourceLocator, workspacePath: null };
  let value: unknown;
  try {
    value = JSON.parse(firstLine) as unknown;
  } catch {
    return { sessionId: sourceLocator, workspacePath: null };
  }
  const header = asRecord(value);
  if (!header || header.type !== 'session') {
    return { sessionId: sourceLocator, workspacePath: null };
  }
  return {
    sessionId: stringValue(header.id) ?? sourceLocator,
    workspacePath: stringValue(header.cwd),
  };
}

/**
 * Parse a decompressed DSH session log into usage samples. One
 * `assistant/message` event per completed model step carries the authoritative
 * provider-reported `data.usage`: input, output, optional cache read/write,
 * and an optional reasoning detail. DSH's convention is that `inputTokens` is
 * already disjoint (cache reads subtracted out) and `outputTokens` is the full
 * completion count that already includes reasoning tokens, so the reasoning
 * field is captured only as a detail.
 */
export function parseDshSession(text: string, sourceLocator: string): CollectorParseResult {
  const samples: SourceUsageSample[] = [];
  const issues: CollectorIssue[] = [];
  const header = readHeader(text, sourceLocator);
  const lines = text.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    if (line.trim().length === 0) continue;
    let record: unknown;
    try {
      record = JSON.parse(line) as unknown;
    } catch {
      issues.push({
        code: 'invalid_json',
        sourceLocator,
        recordNumber: index + 1,
        message: 'A DSH session line is not valid JSON; content was not retained.',
      });
      continue;
    }

    const event = asRecord(record);
    const data = asRecord(event?.data);
    if (!event || event.type !== 'assistant/message' || !data) continue;

    const message = asRecord(data.message);
    const usage = asRecord(data.usage);
    if (!message || !usage) continue;

    const occurredAtUtc = timestampToIso(event.time);
    const input = tokenValue(usage.inputTokens);
    const output = tokenValue(usage.outputTokens);
    if (!occurredAtUtc || input === null || output === null) {
      issues.push({
        code: 'invalid_usage',
        sourceLocator,
        recordNumber: index + 1,
        message: 'A DSH assistant record had incomplete usage metadata.',
      });
      continue;
    }

    // DSH's token-meter treats absent cache fields as zero (bucketsFrom uses
    // `?? 0`), and the DeepSeek adapter never reports a separate cache-write
    // category. So an absent field means a known zero, not an unknown value;
    // treating it as unknown would force every event into the 'partial' bucket
    // and leave it unpriced. Zero-cache reads/writes are valid knowledge.
    const cacheRead = tokenValue(usage.cacheReadTokens) ?? 0;
    const cacheWrite = tokenValue(usage.cacheWriteTokens) ?? 0;
    const reasoning = tokenValue(usage.reasoningTokens);
    const source = asRecord(message.source);
    const seq = typeof event.seq === 'number' ? event.seq : index + 1;
    const reportedTotal = input + cacheRead + cacheWrite + output;

    const tokenObservation: TokenObservation = {
      input: observedTokens(input),
      inputIncludesCacheRead: false,
      cacheRead: knownTokens(cacheRead),
      cacheWrite: knownTokens(cacheWrite),
      output: observedTokens(output),
      outputIncludesReasoning: true,
      reasoning: observedTokens(reasoning),
      reportedTotal,
    };

    samples.push({
      client: 'deepseek-harness',
      sourceLocator,
      sourceRecordId: `${header.sessionId}:${seq}`,
      sourceSessionId: header.sessionId,
      occurredAtUtc,
      workspacePath: header.workspacePath,
      observedProvider: stringValue(source?.provider),
      observedModel: stringValue(source?.model),
      tokenObservation,
      allowlistedUsage: {
        input,
        cacheRead,
        cacheWrite,
        output,
        reasoning,
        reportedTotal,
        reportedCost: null,
      },
    });
  }

  return { samples, issues };
}
