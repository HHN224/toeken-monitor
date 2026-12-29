import { app, BrowserWindow, Menu, screen, Tray } from 'electron';

import {
  DockStateSchema,
  type Appearance,
  type DockCommand,
  type DockPreferences,
} from '../shared/dock';
import { dockBounds, snapDock } from './dock-geometry';
import { DockPreferenceStore } from './dock-preferences';
import { FullscreenGuard } from './fullscreen-guard';
import { securePreferences } from './window-policy';

const trayLabels = {
  zh: ['显示主窗口', '展开贴边小窗', '折叠到边缘', '退出'],
  en: ['Show main window', 'Expand Edge Dock', 'Collapse to edge', 'Quit'],
} as const;

export class DockController {
  private dockWindow: BrowserWindow | null = null;
  private tray: Tray | null = null;
  private readonly store = new DockPreferenceStore(app.getPath('userData'));
  private prefs = this.store.load();
  private dragOffset: number | null = null;
  private dragging = false;
  private fullscreen = false;
  private readonly guard = new FullscreenGuard((active) => {
    this.fullscreen = active;
    const window = this.dockWindow;
    if (!window) return;
    if (active) {
      window.setAlwaysOnTop(false);
      window.hide();
    } else {
      window.setAlwaysOnTop(true, 'floating');
      window.showInactive();
    }
  });

  constructor(
    private readonly mainWindow: BrowserWindow,
    private readonly icon: string,
    private readonly load: (window: BrowserWindow) => Promise<void>,
    private appearance: Appearance,
  ) {}

  get contents() {
    return this.dockWindow?.webContents;
  }

  setAppearance(appearance: Appearance) {
    this.appearance = appearance;
    this.updateMenu();
    this.publish();
  }

  private updateMenu() {
    if (!this.tray) return;
    const [main, expand, collapse, quit] = trayLabels[this.appearance.language];
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: main, click: () => this.restore() },
        { label: expand, click: () => this.expand(true) },
        { label: collapse, click: () => this.expand(false) },
        { type: 'separator' },
        { label: quit, click: () => app.quit() },
      ]),
    );
  }

  private readonly layout = () => {
    if (!this.dockWindow) return;
    const display =
      screen.getAllDisplays().find(({ id }) => id === this.prefs.displayId) ??
      screen.getDisplayMatching(this.mainWindow.getBounds());
    this.dockWindow.setBounds(dockBounds(display.workArea, this.prefs));
  };

  open() {
    if (this.dockWindow) return;
    try {
      const window = new BrowserWindow({
        show: false,
        frame: false,
        transparent: true,
        resizable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        backgroundColor: '#00000000',
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        hasShadow: false,
        webPreferences: { ...securePreferences(), additionalArguments: ['--edge-dock'] },
      });
      this.dockWindow = window;
      this.tray = new Tray(this.icon);
      this.tray.setToolTip('Personal Usage Monitor');
      this.tray.on('double-click', () => this.restore());
      this.updateMenu();
      this.layout();
      screen.on('display-metrics-changed', this.layout);
      screen.on('display-removed', this.layout);
      screen.on('display-added', this.layout);
      window.on('blur', () => {
        if (this.dockWindow !== window) return;
        if (!this.fullscreen && this.prefs.options.autoCollapseOnBlur && this.prefs.expanded)
          this.expand(false);
      });
      window.on('closed', () => {
        if (this.dockWindow === window) this.restore();
      });
      window.webContents.once('render-process-gone', () => {
        if (this.dockWindow === window) this.restore();
      });
      window.once('ready-to-show', () => {
        if (this.dockWindow !== window) return;
        this.mainWindow.hide();
        window.setAlwaysOnTop(true, 'floating');
        if (this.prefs.expanded) window.show();
        else window.showInactive();
        if (process.platform === 'win32')
          this.guard.start(app.getAppMetrics().map(({ pid }) => pid));
      });
      void this.load(window).catch(() => {
        if (this.dockWindow === window) this.restore();
      });
    } catch {
      this.dispose();
      this.mainWindow.show();
    }
  }

  publish() {
    this.contents?.send('dock:state', DockStateSchema.parse({ ...this.prefs, ...this.appearance }));
  }

  private update(changes: Partial<DockPreferences>) {
    this.prefs = { ...this.prefs, ...changes };
    this.layout();
    this.publish();
    this.store.save(this.prefs);
  }

  private expand(expanded: boolean) {
    this.dragOffset = null;
    this.dragging = false;
    this.update({ expanded });
    if (expanded && !this.fullscreen) this.dockWindow?.show();
  }

  command(command: DockCommand) {
    const window = this.dockWindow;
    if (!window) return;
    switch (command.type) {
      case 'restore':
        return this.restore();
      case 'collapse':
      case 'expand':
        return this.expand(command.type === 'expand');
      case 'option':
        return this.update({ options: { ...this.prefs.options, [command.key]: command.enabled } });
      case 'drag': {
        if (command.phase === 'end') {
          if (this.dragging) this.store.save(this.prefs);
          this.dragOffset = null;
          this.dragging = false;
          return;
        }
        const point = screen.getCursorScreenPoint();
        const bounds = window.getBounds();
        if (command.phase === 'start') {
          this.dragging = false;
          this.dragOffset = point.y - bounds.y;
        } else if (this.dragOffset !== null) {
          const display = screen.getDisplayNearestPoint(point);
          const position = snapDock(display.workArea, point, this.dragOffset, bounds.height);
          const changedEdge = position.edge !== this.prefs.edge;
          this.dragging = true;
          this.prefs = { ...this.prefs, ...position, displayId: display.id };
          window.setBounds(dockBounds(display.workArea, this.prefs));
          if (changedEdge) this.publish();
        }
      }
    }
  }

  private restore() {
    this.dispose();
    if (!this.mainWindow.isDestroyed()) this.mainWindow.show();
  }

  dispose() {
    const window = this.dockWindow;
    this.dockWindow = null;
    this.guard.stop();
    this.fullscreen = false;
    this.dragOffset = null;
    this.dragging = false;
    screen.off('display-metrics-changed', this.layout);
    screen.off('display-removed', this.layout);
    screen.off('display-added', this.layout);
    this.tray?.destroy();
    this.tray = null;
    if (window && !window.isDestroyed()) window.destroy();
  }
}
