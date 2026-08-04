import { homedir } from 'node:os';
import { join } from 'node:path';

import { app, BrowserWindow, ipcMain } from 'electron';

import { BootstrapStateSchema } from '../shared/contracts';
import { DashboardOverviewSchema, RangePresetSchema } from '../shared/dashboard';
import { ApplicationRuntime } from './application-runtime';

let runtime: ApplicationRuntime | null = null;
let stopping = false;

function registerIpcHandlers(application: ApplicationRuntime): void {
  ipcMain.handle('app:get-bootstrap-state', () =>
    BootstrapStateSchema.parse(application.bootstrap()),
  );
  ipcMain.handle('dashboard:get-overview', (_event, range: unknown) =>
    DashboardOverviewSchema.parse(application.overview(RangePresetSchema.parse(range))),
  );
  ipcMain.handle('usage:refresh', async (_event, range: unknown) => {
    const preset = RangePresetSchema.parse(range);
    await application.refresh();
    return DashboardOverviewSchema.parse(application.overview(preset));
  });
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#0c1017',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    const currentUrl = window.webContents.getURL();
    if (currentUrl && url !== currentUrl) event.preventDefault();
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return window;
}

app.whenReady().then(async () => {
  runtime = await ApplicationRuntime.create(app.getPath('userData'), homedir(), app.getVersion());
  registerIpcHandlers(runtime);
  createWindow();
  runtime.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (stopping) return;
  stopping = true;
  void runtime?.stop().finally(() => app.quit());
});
