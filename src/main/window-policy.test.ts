import { it, expect } from 'vitest';
import { isTrustedFrame } from './window-policy';
import { localPage } from './security/renderer-policy';

it.each([localPage, 'http://127.0.0.1:5173/'])(
  'accepts only the authorized window and its exact top-level page at %s',
  (page) => {
    const mainFrame = { url: page } as Electron.WebFrameMain;
    const dockFrame = { url: page } as Electron.WebFrameMain;
    const main = { mainFrame } as Electron.WebContents;
    const dock = { mainFrame: dockFrame } as Electron.WebContents;
    const event = { sender: dock, senderFrame: dockFrame };
    expect(isTrustedFrame(event, dock, page)).toBe(true);
    expect(isTrustedFrame({ sender: main, senderFrame: mainFrame }, main, page)).toBe(true);
    expect(isTrustedFrame(event, main, page)).toBe(false);
    expect(isTrustedFrame(event, undefined, page)).toBe(false);
    expect(isTrustedFrame({ ...event, senderFrame: null }, dock, page)).toBe(false);
    expect(isTrustedFrame({ ...event, senderFrame: mainFrame }, dock, page)).toBe(false);
    expect(isTrustedFrame(event, dock, page + 'other')).toBe(false);
    expect(isTrustedFrame(event, dock, 'https://example.com/')).toBe(false);
  },
);
