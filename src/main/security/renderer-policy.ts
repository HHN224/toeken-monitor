import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Session } from 'electron';

export const localPage = 'monitor://app/index.html';

const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "worker-src 'none'",
].join('; ');

export function rendererPage(packaged: boolean, devUrl?: string): string {
  if (packaged || !devUrl || !URL.canParse(devUrl)) return localPage;
  const url = new URL(devUrl);
  return ['http:', 'https:'].includes(url.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    !url.username &&
    !url.password
    ? url.href
    : localPage;
}

// No file:// access. Only the built entry point and Vite's flat asset names are served.
export async function rendererResponse(root: string, url: string): Promise<Response> {
  const asset = /^monitor:\/\/app\/(assets\/[\w-]+\.(js|css))$/.exec(url);
  const file = url === localPage ? 'index.html' : asset?.[1];
  if (!file) return new Response(null, { status: 404 });

  const type = !asset ? 'text/html' : asset[2] === 'css' ? 'text/css' : 'text/javascript';
  try {
    return new Response(await readFile(join(root, file), 'utf8'), {
      headers: {
        'Content-Type': type + '; charset=utf-8',
        'Content-Security-Policy': policy,
        'X-Content-Type-Options': 'nosniff',
        'X-DNS-Prefetch-Control': 'off',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export function secureSession(session: Session, page: string, root: string): void {
  session.setPermissionCheckHandler(() => false);
  session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  if (page !== localPage) return;

  session.webRequest.onBeforeRequest(({ url }, respond) => {
    respond({ cancel: !url.startsWith('monitor://app/') && !url.startsWith('data:') });
  });
  session.protocol.handle('monitor', (request) => rendererResponse(root, request.url));
}
