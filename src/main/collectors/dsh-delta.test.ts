import { describe, expect, it } from 'vitest';

import { collectDshDelta } from './dsh-delta';
import { IdentityHasher } from '../security/identity-hasher';
import { normalizeTokenObservation } from '../domain/token-normalization';

describe('DeepSeek Harness delta collector', () => {
  it('captures an untouched file exactly once and re-reads it after a signature change', async () => {
    const hasher = new IdentityHasher(Buffer.alloc(32, 9));
    // Build a real zstd-compressed session log for two files.
    const { zstdCompressSync } = await import('node:zlib');
    const make = (id: string, input: number, output: number) =>
      zstdCompressSync(
        Buffer.from(
          [
            JSON.stringify({
              type: 'session',
              version: 0,
              id,
              createdAt: 1788317440002,
              cwd: 'C:\\proj',
              delegationDepth: 0,
            }),
            JSON.stringify({
              type: 'assistant/message',
              seq: 1,
              time: new Date().getTime(),
              data: {
                turn: 1,
                step: 1,
                message: {
                  role: 'assistant',
                  source: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
                },
                usage: {
                  inputTokens: input,
                  outputTokens: output,
                  cacheReadTokens: 0,
                  reasoningTokens: 5,
                },
              },
            }),
            '',
          ].join('\n'),
        ),
      );

    // We cannot write to a temp dir easily in this test, so exercise the pure
    // parse path and the signature logic via the collector's public surface by
    // writing into a system temp dir.
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const dir = await mkdtemp(join(tmpdir(), 'dsh-'));
    const filePath = join(dir, 'session-a.jsonl.zstd');
    await writeFile(filePath, make('session-a', 100, 20));

    const first = await collectDshDelta(dir, null, hasher);
    expect(first.samples).toHaveLength(1);
    expect(first.scannedFiles).toBe(1);
    expect(first.samples[0]?.sourceSessionId).toBe('session-a');
    expect(first.cursor.files).toEqual(
      expect.objectContaining({
        [hasher.hash('source-file', 'deepseek-harness', 'session-a.jsonl.zstd')]:
          expect.any(String),
      }),
    );

    // Same signature: no re-parse.
    const second = await collectDshDelta(dir, first.cursor, hasher);
    expect(second.samples).toHaveLength(0);
    expect(second.scannedFiles).toBe(0);

    // Append a new event: signature changes -> re-read, de-dup keeps count single.
    const extra = zstdCompressSync(
      Buffer.from(
        JSON.stringify({
          type: 'assistant/message',
          seq: 2,
          time: new Date().getTime(),
          data: {
            turn: 1,
            step: 2,
            message: {
              role: 'assistant',
              source: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
            },
            usage: { inputTokens: 50, outputTokens: 10, cacheReadTokens: 0 },
          },
        }) + '\n',
      ),
    );
    await writeFile(filePath, Buffer.concat([make('session-a', 100, 20), extra]));
    const third = await collectDshDelta(dir, second.cursor, hasher);
    expect(third.samples.length).toBeGreaterThanOrEqual(1);

    await rm(dir, { recursive: true, force: true });
  });

  it('parses usage into a normalized total (disjoint input, output includes reasoning)', () => {
    const sample = normalizeTokenObservation({
      input: { status: 'known', value: 100 },
      inputIncludesCacheRead: false,
      cacheRead: { status: 'known', value: 50 },
      cacheWrite: { status: 'known', value: 0 },
      output: { status: 'known', value: 20 },
      outputIncludesReasoning: true,
      reasoning: { status: 'known', value: 5 },
      reportedTotal: 170,
    });
    expect(sample.normalizedTotal).toBe(170);
    expect(sample.status).toBe('complete');
  });
});
