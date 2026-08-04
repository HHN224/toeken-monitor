import { describe, expect, it } from 'vitest';

import { IdentityHasher } from './identity-hasher';

describe('IdentityHasher', () => {
  it('is deterministic within one installation and separates namespaces', () => {
    const hasher = new IdentityHasher(Buffer.alloc(32, 3));
    expect(hasher.hash('source', 'value')).toBe(hasher.hash('source', 'value'));
    expect(hasher.hash('source', 'value')).not.toBe(hasher.hash('session', 'value'));
    expect(hasher.hash('source', 'value')).not.toContain('value');
  });
});
