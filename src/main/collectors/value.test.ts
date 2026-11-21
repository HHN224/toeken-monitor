import { describe, expect, it } from 'vitest';

import { timestampToIso } from './value';

describe('timestampToIso', () => {
  it('accepts epoch milliseconds stored as a string', () => {
    expect(timestampToIso('1788317500000')).toBe('2026-09-02T02:51:40.000Z');
  });

  it('accepts epoch seconds stored as a string', () => {
    expect(timestampToIso('1788317500')).toBe('2026-09-02T02:51:40.000Z');
  });

  it('keeps ISO timestamps unchanged', () => {
    expect(timestampToIso('2026-08-01T00:01:00Z')).toBe('2026-08-01T00:01:00.000Z');
  });
});
