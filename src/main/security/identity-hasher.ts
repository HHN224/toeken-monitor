import { createHmac, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export class IdentityHasher {
  public constructor(private readonly key: Buffer) {
    if (key.byteLength < 32)
      throw new Error('Identity hashing key must contain at least 32 bytes.');
  }

  public hash(namespace: string, ...parts: Array<string | number | null>): string {
    const hmac = createHmac('sha256', this.key);
    hmac.update(namespace);
    for (const part of parts) {
      hmac.update('\0');
      hmac.update(part === null ? '<null>' : String(part));
    }
    return hmac.digest('base64url');
  }
}

export async function loadIdentityHasher(userDataDirectory: string): Promise<IdentityHasher> {
  await mkdir(userDataDirectory, { recursive: true });
  const keyPath = join(userDataDirectory, 'identity.key');

  try {
    return new IdentityHasher(await readFile(keyPath));
  } catch (error) {
    if (!isMissingFileError(error)) throw error;
  }

  const key = randomBytes(32);
  try {
    await writeFile(keyPath, key, { flag: 'wx', mode: 0o600 });
    return new IdentityHasher(key);
  } catch (error) {
    if (!isAlreadyExistsError(error)) throw error;
    return new IdentityHasher(await readFile(keyPath));
  }
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

function isAlreadyExistsError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}
