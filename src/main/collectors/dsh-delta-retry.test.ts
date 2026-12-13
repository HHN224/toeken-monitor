import type * as FsPromises from 'node:fs/promises';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const readFileMock = vi.hoisted(() => vi.fn());

vi.mock('node:fs/promises', async () => {
  const actual = await vi.importActual<typeof FsPromises>('node:fs/promises');
  return {
    ...actual,
    readFile: (...args: Parameters<typeof actual.readFile>) => readFileMock(...args),
  };
});

import { IdentityHasher } from '../security/identity-hasher';
import { collectDshDelta } from './dsh-delta';

describe('DeepSeek Harness delta cursor', () => {
  beforeEach(() => {
    readFileMock.mockReset();
  });

  it('retries a session log when the first read fails', async () => {
    const actual = await vi.importActual<typeof FsPromises>('node:fs/promises');
    readFileMock.mockImplementation((...args: Parameters<typeof actual.readFile>) =>
      actual.readFile(...args),
    );
    readFileMock.mockRejectedValueOnce(new Error('busy'));

    const hasher = new IdentityHasher(Buffer.alloc(32, 9));
    const dir = await mkdtemp(join(tmpdir(), 'dsh-retry-'));
    const filePath = join(dir, 'session-a.jsonl.zstd');
    await writeFile(
      filePath,
      zstdCompressSync(
        Buffer.from(
          [
            JSON.stringify({
              type: 'session',
              version: 0,
              id: 'session-a',
              createdAt: 1_788_317_440_002,
              cwd: 'C:\\proj',
              delegationDepth: 0,
            }),
            JSON.stringify({
              type: 'assistant/message',
              seq: 1,
              time: 1_788_317_440_002,
              data: {
                turn: 1,
                step: 1,
                message: {
                  role: 'assistant',
                  source: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
                },
                usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0 },
              },
            }),
            '',
          ].join('\n'),
        ),
      ),
    );

    try {
      const first = await collectDshDelta(dir, null, hasher);
      expect(first.samples).toHaveLength(0);
      expect(first.issues.map((issue) => issue.code)).toEqual(['read_error']);
      expect(first.cursor.files).toEqual({});

      const second = await collectDshDelta(dir, first.cursor, hasher);
      expect(second.samples).toHaveLength(1);
      expect(second.scannedFiles).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
