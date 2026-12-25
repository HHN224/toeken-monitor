import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

import { app, BrowserWindow, dialog, ipcMain, protocol, session } from 'electron';

import { BootstrapStateSchema } from '../shared/contracts';
import { DeleteResultSchema, ExportResultSchema } from '../shared/data-management';
import { DashboardOverviewSchema, RangePresetSchema } from '../shared/dashboard';
import { ApplicationRuntime } from './application-runtime';
import { rendererPage, secureSession } from './security/renderer-policy';

protocol.registerSchemesAsPrivileged([
  { scheme: 'monitor', privileges: { standard: true, secure: true } },
]);
const page = rendererPage(app.isPackaged, process.env.ELECTRON_RENDERER_URL);
let mainWindow: BrowserWindow | null = null;

let runtime: ApplicationRuntime | null = null;
let stopping = false;

function handle(channel: string, action: (value: unknown) => unknown): void {
  ipcMain.handle(channel, async (event, value: unknown) => {
    const frame = event.senderFrame;
    if (
      !mainWindow ||
      event.sender !== mainWindow.webContents ||
      !frame ||
      frame !== event.sender.mainFrame ||
      frame.url !== page
    ) {
      throw new Error('Untrusted renderer.');
    }
    try {
      return await action(value);
    } catch {
      // Electron logs rejected handler errors and forwards their messages to the renderer.
      throw new Error('Local usage operation failed.');
    }
  });
}

function registerIpcHandlers(application: ApplicationRuntime): void {
  handle('app:get-bootstrap-state', () => BootstrapStateSchema.parse(application.bootstrap()));
  handle('dashboard:get-overview', (range: unknown) =>
    DashboardOverviewSchema.parse(application.overview(RangePresetSchema.parse(range))),
  );
  handle('usage:refresh', async (range: unknown) => {
    const preset = RangePresetSchema.parse(range);
    await application.refresh();
    return DashboardOverviewSchema.parse(application.overview(preset));
  });
  handle('usage:export', async (range: unknown) => {
    const preset = RangePresetSchema.parse(range);
    const exported = application.exportCsv(preset);
    const date = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog({
      title: 'Export usage metadata',
      defaultPath: join(app.getPath('documents'), `usage-monitor-${preset}-${date}.csv`),
      filters: [{ name: 'CSV files', extensions: ['csv'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    if (result.canceled || !result.filePath) {
      return ExportResultSchema.parse({
        canceled: true,
        rows: 0,
        fileName: null,
      });
    }

    await writeFile(result.filePath, exported.contents, 'utf8');
    return ExportResultSchema.parse({
      canceled: false,
      rows: exported.rows,
      fileName: basename(result.filePath),
    });
  });
  handle('usage:delete-imported', async () =>
    DeleteResultSchema.parse(await application.deleteImportedUsage()),
  );
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    icon: join(app.getAppPath(), 'build/icon.png'),
    backgroundColor: '#0c1017',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = window;
  window.once('closed', () => {
    mainWindow = null;
  });
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-redirect', (event) => event.preventDefault());
  void window.loadURL(page).catch(() => {
    dialog.showErrorBox('Personal Usage Monitor', 'Unable to load the dashboard.');
    app.quit();
  });

  return window;
}

app
  .whenReady()
  .then(async () => {
    secureSession(session.defaultSession, page, join(__dirname, '../renderer'));
    runtime = await ApplicationRuntime.create(app.getPath('userData'), homedir(), app.getVersion());
    registerIpcHandlers(runtime);
    createWindow();
    runtime.start();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  })
  .catch(() => {
    dialog.showErrorBox('Personal Usage Monitor', 'Unable to initialize local usage monitoring.');
    app.quit();
  });

app.on('window-all-closed', () => {
  if (stopping) return;
  stopping = true;
  void runtime?.stop().then(
    () => app.quit(),
    () => app.quit(),
  );
});
