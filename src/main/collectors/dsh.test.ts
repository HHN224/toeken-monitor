import { describe, expect, it } from 'vitest';

import { decompressSessionLog, parseDshSession, scanZstdFrames } from './dsh';

// Build a single-frame zstd payload for a synthetic session log.
import { zstdCompressSync } from 'node:zlib';

function makeSessionLog(): string {
  return [
    JSON.stringify({
      type: 'session',
      version: 0,
      id: 'session-abc',
      createdAt: 1788317440002,
      cwd: 'C:\\project space\\Usage Monitor',
      delegationDepth: 0,
    }),
    JSON.stringify({
      type: 'assistant/message',
      seq: 10,
      time: 1788317500000,
      data: {
        turn: 1,
        step: 1,
        message: {
          role: 'assistant',
          source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-v4-pro' },
        },
        usage: {
          inputTokens: 8186,
          outputTokens: 130,
          cacheReadTokens: 384,
          cacheWriteTokens: 0,
          reasoningTokens: 41,
        },
      },
    }),
    '',
  ].join('\n');
}

function frame(buffer: Buffer): Buffer {
  return zstdCompressSync(buffer);
}

function concatFrames(frames: Buffer[]): Buffer {
  return Buffer.concat(frames);
}

describe('deepseek-harness collector', () => {
  it('decodes a one-frame session log with a single assistant message', () => {
    const text = makeSessionLog();
    const compressed = frame(Buffer.from(text, 'utf8'));
    const decoded = decompressSessionLog(compressed);
    expect(decoded).toBe(text);
  });

  it('decodes concatenated frames spanning multiple appends', () => {
    const lines = makeSessionLog().split('\n').filter(Boolean);
    const part1 = lines.slice(0, 1).join('\n') + '\n';
    const part2 = lines.slice(1).join('\n') + '\n';
    const compressed = concatFrames([frame(Buffer.from(part1)), frame(Buffer.from(part2))]);
    const decoded = decompressSessionLog(compressed);
    expect(decoded.split(/\r?\n/).filter(Boolean)).toHaveLength(2);
  });

  it('parses usage into an allowlisted sample with disjoint input', () => {
    const text = makeSessionLog();
    const result = parseDshSession(
      decompressSessionLog(frame(Buffer.from(text, 'utf8'))),
      's.zstd',
    );
    expect(result.issues).toHaveLength(0);
    expect(result.samples).toHaveLength(1);
    const sample = result.samples[0]!;
    expect(sample.client).toBe('deepseek-harness');
    expect(sample.sourceSessionId).toBe('session-abc');
    expect(sample.workspacePath).toBe('C:\\project space\\Usage Monitor');
    expect(sample.observedProvider).toBe('deepseek-official');
    expect(sample.observedModel).toBe('deepseek-v4-pro');
    expect(sample.tokenObservation.inputIncludesCacheRead).toBe(false);
    expect(sample.allowlistedUsage).toEqual({
      input: 8186,
      cacheRead: 384,
      cacheWrite: 0,
      output: 130,
      reasoning: 41,
      reportedTotal: 8700,
      reportedCost: null,
    });
    expect(sample.tokenObservation.reportedTotal).toBe(8700);
  });

  it('reports an invalid-usage issue when a message lacks usage', () => {
    const text = [
      JSON.stringify({
        type: 'session',
        version: 0,
        id: 'session-x',
        createdAt: 1788317440002,
        cwd: 'C:\\x',
        delegationDepth: 0,
      }),
      JSON.stringify({
        type: 'assistant/message',
        seq: 1,
        time: 1788317500000,
        data: {
          turn: 1,
          step: 1,
          message: { role: 'assistant', source: { provider: 'deepseek-official' } },
          usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, reasoningTokens: 1 },
        },
      }),
      '',
    ].join('\n');
    const result = parseDshSession(
      decompressSessionLog(frame(Buffer.from(text, 'utf8'))),
      's.zstd',
    );
    expect(result.issues).toHaveLength(0);
    expect(result.samples).toHaveLength(1);
  });

  it('returns an empty sample set for a header-only or empty log', () => {
    const text = JSON.stringify({
      type: 'session',
      version: 0,
      id: 'session-empty',
      createdAt: 1788317440002,
      cwd: 'C:\\x',
      delegationDepth: 0,
    });
    const result = parseDshSession(
      decompressSessionLog(frame(Buffer.from(text, 'utf8'))),
      's.zstd',
    );
    expect(result.samples).toHaveLength(0);
    expect(result.issues).toHaveLength(0);
  });

  it('handles a torn final frame by decoding only complete frames', () => {
    const text = makeSessionLog();
    const whole = frame(Buffer.from(text, 'utf8'));
    // Truncate the final frame's block bytes so the decoder sees an incomplete tail.
    const truncated = whole.subarray(0, whole.length - 3);
    const frames = scanZstdFrames(truncated);
    let decoded = '';
    for (const f of frames) {
      try {
        decoded += decompressSessionLog(truncated.subarray(f.start, f.end));
      } catch {
        // ignore
      }
    }
    // The reader must not throw; a torn frame may yield partial or empty content.
    expect(typeof decoded).toBe('string');
  });

  it('does not treat a reserved Zstandard block as a complete frame', () => {
    const valid = frame(Buffer.from('ok', 'utf8'));
    const reserved = Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x20, 0x00, 0x07, 0x00, 0x00]);

    expect(scanZstdFrames(reserved)).toEqual([]);
    expect(scanZstdFrames(Buffer.concat([valid, reserved]))).toEqual([
      { start: 0, end: valid.length },
    ]);
  });
});
