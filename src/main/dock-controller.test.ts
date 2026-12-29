import { EventEmitter } from 'node:events';
import type { BrowserWindow } from 'electron';
import { expect, it, vi, afterEach } from 'vitest';
import { DockController } from './dock-controller';
import { DockPreferencesSchema } from '../shared/dock';

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  save: vi.fn(),
  cursor: vi.fn(),
  destroyTray: vi.fn(),
  menu: vi.fn(),
  fullscreen: (_active: boolean) => {},
}));

vi.mock('./fullscreen-guard', () => ({
  FullscreenGuard: class {
    constructor(change: typeof mocks.fullscreen) {
      mocks.fullscreen = change;
    }
    start = mocks.start;
    stop = mocks.stop;
  },
}));
vi.mock('./dock-preferences', () => ({
  DockPreferenceStore: class {
    load() {
      return DockPreferencesSchema.parse({});
    }
    save = mocks.save;
  },
}));

vi.mock('electron', () => ({
  app: { getPath: () => '', getAppMetrics: () => [{ pid: 123 }] },
  BrowserWindow: class extends EventEmitter {
    webContents = Object.assign(new EventEmitter(), { send: vi.fn() });
    show = vi.fn();
    showInactive = vi.fn();
    setAlwaysOnTop = vi.fn();
    hide = vi.fn();
    destroy = vi.fn(() => this.emit('blur'));
    setBounds = vi.fn();
    getBounds = () => ({ y: 415, height: 210 });
    isDestroyed = () => false;
  },
  screen: Object.assign(new EventEmitter(), {
    getAllDisplays: () => [],
    getCursorScreenPoint: mocks.cursor,
    getDisplayNearestPoint: () => ({
      id: 7,
      workArea: { x: -1600, y: 80, width: 1600, height: 1000 },
    }),
    getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
  }),
  Menu: { buildFromTemplate: mocks.menu },
  Tray: class extends EventEmitter {
    setToolTip = vi.fn();
    setContextMenu = vi.fn();
    destroy = mocks.destroyTray;
  },
}));

function setup() {
  const main = { isDestroyed: () => false, getBounds: vi.fn(), hide: vi.fn(), show: vi.fn() };
  const load = vi.fn(async (_window: BrowserWindow) => {});
  const controller = new DockController(main as unknown as BrowserWindow, 'icon.png', load, {
    language: 'zh',
    theme: 'pixel',
  });
  controller.open();
  controller.open();
  expect(load).toHaveBeenCalledOnce();
  expect(main.hide).not.toHaveBeenCalled();
  const window = load.mock.calls[0]![0];
  window.emit('ready-to-show');
  expect(main.hide).toHaveBeenCalledOnce();
  return { controller, window, main };
}

afterEach(() => vi.clearAllMocks());

it('yields topmost status, never focuses on recovery and releases the tray and watcher on return', () => {
  const { window, controller, main } = setup();
  if (process.platform === 'win32') expect(mocks.start).toHaveBeenCalledWith([123]);
  expect(window.show).toHaveBeenCalledOnce();
  mocks.fullscreen(true);
  expect(window.setAlwaysOnTop).toHaveBeenLastCalledWith(false);
  expect(window.hide).toHaveBeenCalledOnce();
  window.emit('blur');
  expect(mocks.save).not.toHaveBeenCalled();
  mocks.fullscreen(false);
  expect(window.setAlwaysOnTop).toHaveBeenLastCalledWith(true, 'floating');
  expect(window.showInactive).toHaveBeenCalledOnce();
  expect(window.show).toHaveBeenCalledOnce();
  controller.command({ type: 'restore' });
  expect(mocks.stop).toHaveBeenCalledOnce();
  expect(mocks.destroyTray).toHaveBeenCalledOnce();
  expect(window.destroy).toHaveBeenCalledOnce();
  expect(mocks.save).not.toHaveBeenCalled();
  expect(main.show).toHaveBeenCalledOnce();
  expect(controller.contents).toBeUndefined();
});

it('resizes on blur unless disabled and publishes live appearance to the tray and renderer', () => {
  const { window, controller } = setup();
  expect(mocks.menu.mock.calls[0]![0][0].label).toBe('显示主窗口');
  window.emit('blur');
  expect(window.setBounds).toHaveBeenLastCalledWith(
    expect.objectContaining({ width: 34, height: 92 }),
  );
  controller.command({ type: 'expand' });
  controller.command({ type: 'option', key: 'autoCollapseOnBlur', enabled: false });
  window.emit('blur');
  expect(window.setBounds).toHaveBeenLastCalledWith(
    expect.objectContaining({ width: 304, height: 210 }),
  );
  controller.setAppearance({ language: 'en', theme: 'classic' });
  expect(mocks.menu.mock.calls[1]![0][0].label).toBe('Show main window');
  expect(window.webContents.send).toHaveBeenLastCalledWith(
    'dock:state',
    expect.objectContaining({
      language: 'en',
      theme: 'classic',
      expanded: true,
    }),
  );
  controller.dispose();
});

it('moves across monitors using the native cursor and only writes after a drag', () => {
  const { controller, window } = setup();
  mocks.cursor.mockReturnValueOnce({ x: 1750, y: 430 }).mockReturnValue({ x: -1400, y: 490 });
  controller.command({ type: 'drag', phase: 'start' });
  controller.command({ type: 'drag', phase: 'move' });
  expect(window.setBounds).toHaveBeenLastCalledWith({ x: -1600, y: 475, width: 304, height: 210 });
  expect(mocks.save).not.toHaveBeenCalled();
  controller.command({ type: 'drag', phase: 'end' });
  expect(mocks.save).toHaveBeenCalledWith(
    expect.objectContaining({ edge: 'left', displayId: 7, yRatio: 0.5 }),
  );
  controller.command({ type: 'drag', phase: 'start' });
  controller.command({ type: 'drag', phase: 'end' });
  expect(mocks.save).toHaveBeenCalledOnce();
  controller.dispose();
});
