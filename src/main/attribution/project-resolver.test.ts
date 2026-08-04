import { describe, expect, it } from 'vitest';

import { sanitizeGitRemote } from './project-resolver';

describe('sanitizeGitRemote', () => {
  it('removes credentials from HTTPS remotes', () => {
    expect(sanitizeGitRemote('https://user:secret@example.com/org/repo.git')).toBe(
      'example.com/org/repo',
    );
  });

  it('normalizes SCP-style remotes without retaining the username', () => {
    expect(sanitizeGitRemote('git@example.com:org/repo.git')).toBe('example.com/org/repo');
  });
});
