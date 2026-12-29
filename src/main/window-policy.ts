import { join } from 'node:path';
import type { IpcMainEvent, WebContents } from 'electron';

export function isTrustedFrame(
  event: Pick<IpcMainEvent, 'sender' | 'senderFrame'>,
  expected: WebContents | undefined,
  page: string,
): boolean {
  const frame = event.senderFrame;
  return (
    expected !== undefined &&
    event.sender === expected &&
    frame !== null &&
    frame === expected.mainFrame &&
    frame.url === page
  );
}

export function securePreferences() {
  return {
    preload: join(__dirname, '../preload/index.cjs'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}
