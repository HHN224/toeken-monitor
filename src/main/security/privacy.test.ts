import { describe, expect, it } from 'vitest';

import { displayPath, isLocalWorkspace, modelLabel, projectLabel } from './privacy';

describe('privacy helpers', () => {
  it('accepts local Windows and POSIX paths while rejecting UNC shares and control chars', () => {
    expect(isLocalWorkspace('C:\\Users\\alice\\repo')).toBe(true);
    expect(isLocalWorkspace('/home/alice/repo')).toBe(true);
    expect(isLocalWorkspace('\\\\fileserver\\share\\repo')).toBe(false);
    expect(isLocalWorkspace('//fileserver/share/repo')).toBe(false);
    expect(isLocalWorkspace('C:\\Users\\alice\nrepo')).toBe(false);
  });

  it('redacts current user home, foreign user profiles, WSL home paths, and network paths', () => {
    expect(displayPath('C:\\Users\\Alice\\Desktop\\demo', 'C:\\Users\\Alice')).toBe(
      '~/Desktop/demo',
    );
    expect(displayPath('\\\\?\\D:\\Projects\\demo', 'C:\\Users\\Alice')).toBe('D:/Projects/demo');
    expect(displayPath('/mnt/c/Users/Bob/work', 'C:\\Users\\Alice')).toBe('~/work');
    expect(displayPath('/home/carol/app', 'C:\\Users\\Alice')).toBe('~/app');
    expect(displayPath('\\\\corp-nas\\team\\secret', 'C:\\Users\\Alice')).toBe('[network path]');
  });

  it('sanitizes path-like or oversized model labels and unsafe project names', () => {
    expect(modelLabel('gpt-5.6-codex')).toBe('gpt-5.6-codex');
    expect(modelLabel('C:\\secret\\model.gguf')).toBeNull();
    expect(modelLabel('https://user:pass@example.com/model')).toBeNull();
    expect(modelLabel('x'.repeat(257))).toBeNull();
    expect(projectLabel('usage-monitor')).toBe('usage-monitor');
    expect(projectLabel('secret?token=123')).toBe('Private project');
  });
});
