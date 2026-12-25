import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { localPage, rendererPage, rendererResponse } from './renderer-policy';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('renderer security policy', () => {
  it('forces monitor://app/index.html when packaged or given non-loopback dev URLs', () => {
    expect(rendererPage(true, 'http://localhost:5173')).toBe(localPage);
    expect(rendererPage(false, 'https://evil.example.com/app')).toBe(localPage);
    expect(rendererPage(false, 'http://user:pass@127.0.0.1:5173/')).toBe(localPage);
    expect(rendererPage(false, 'http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173/');
    expect(rendererPage(false, 'http://localhost:5173/')).toBe('http://localhost:5173/');
  });

  it('serves only index.html and flat assets with strict CSP and blocks path traversal', async () => {
    const root = await mkdtemp(join(tmpdir(), 'usage-monitor-policy-'));
    tempDirs.push(root);
    await mkdir(join(root, 'assets'), { recursive: true });
    await writeFile(join(root, 'index.html'), '<!doctype html><html></html>', 'utf8');
    await writeFile(join(root, 'assets', 'index-abc123.js'), 'console.log(1);', 'utf8');

    const htmlRes = await rendererResponse(root, localPage);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('Content-Security-Policy')).toContain("connect-src 'none'");
    expect(htmlRes.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(htmlRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    const jsRes = await rendererResponse(root, 'monitor://app/assets/index-abc123.js');
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('Content-Type')).toContain('text/javascript');

    const traversal = await rendererResponse(root, 'monitor://app/assets/../../secret.txt');
    expect(traversal.status).toBe(404);

    const other = await rendererResponse(root, 'file:///C:/Windows/win.ini');
    expect(other.status).toBe(404);
  });
});
