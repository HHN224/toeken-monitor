import type * as FsPromises from 'node:fs/promises';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import { collectJsonDirectoryDelta } from './json-directory-delta';

describe('JSON directory delta cursor', () => {
  beforeEach(() => {
    readFileMock.mockReset();
  });

  it('retries a session file when the first read fails', async () => {
    const actual = await vi.importActual<typeof FsPromises>('node:fs/promises');
    readFileMock.mockImplementation((...args: Parameters<typeof actual.readFile>) =>
      actual.readFile(...args),
    );
    readFileMock.mockRejectedValueOnce(new Error('busy'));

    const hasher = new IdentityHasher(Buffer.alloc(32, 5));
    const dir = await mkdtemp(join(tmpdir(), 'json-retry-'));
    const filePath = join(dir, 'session.jsonl');
    await writeFile(
      filePath,
      [
        JSON.stringify({
          type: 'session',
          id: 'pi-session',
          timestamp: '2026-08-01T00:00:00Z',
          cwd: 'D:/project',
        }),
        JSON.stringify({
          type: 'message',
          id: 'pi-message',
          timestamp: '2026-08-01T00:01:00Z',
          message: {
            role: 'assistant',
            provider: 'anthropic',
            model: 'claude-test',
            usage: {
              input: 10,
              output: 20,
              reasoning: 5,
              cacheRead: 30,
              cacheWrite: 40,
              totalTokens: 100,
            },
          },
        }),
      ].join('\n'),
    );

    try {
      const first = await collectJsonDirectoryDelta('pi', dir, null, hasher);
      expect(first.samples).toHaveLength(0);
      expect(first.issues.map((issue) => issue.code)).toEqual(['read_error']);
      expect(first.cursor.files).toEqual({});

      const second = await collectJsonDirectoryDelta('pi', dir, first.cursor, hasher);
      expect(second.samples).toHaveLength(1);
      expect(second.scannedFiles).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
