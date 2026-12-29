import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

import { app, BrowserWindow, dialog, ipcMain, protocol, session } from 'electron';
import { z } from 'zod';

import {
  AddCustomSourceInputSchema,
  AgentClientIdSchema,
  BootstrapStateSchema,
  PickSourcePathKindSchema,
  PickSourcePathResultSchema,
  type Language,
} from '../shared/contracts';
import { DeleteResultSchema, ExportResultSchema } from '../shared/data-management';
import { DashboardOverviewSchema, RangePresetSchema } from '../shared/dashboard';
import { AppearanceSchema, DockCommandSchema, DockSummarySchema } from '../shared/dock';
import { isTrustedFrame, securePreferences } from './window-policy';
import { DockController } from './dock-controller';
import { ApplicationRuntime } from './application-runtime';
import { displayPath, isLocalWorkspace } from './security/privacy';
import { rendererPage, secureSession } from './security/renderer-policy';

protocol.registerSchemesAsPrivileged([
  { scheme: 'monitor', privileges: { standard: true, secure: true } },
]);
const page = rendererPage(app.isPackaged, process.env.ELECTRON_RENDERER_URL);
const icon = join(app.getAppPath(), 'build/icon.png');
let dock: DockController | null = null;
let mainWindow: BrowserWindow | null = null;

let runtime: ApplicationRuntime | null = null;
let stopping = false;
let language: Language = 'en';

const dialogCopy = {
  en: {
    csvFiles: 'CSV files',
    exportUsageMetadata: 'Export usage metadata',
    selectAgentDirectory: 'Select agent session directory',
    selectAgentLogOrSqlite: 'Select agent session log or SQLite file',
    unableToLoadDashboard: 'Unable to load the dashboard.',
    unableToInitialize: 'Unable to initialize local usage monitoring.',
  },
  zh: {
    csvFiles: 'CSV 文件',
    exportUsageMetadata: '导出用量元数据',
    selectAgentDirectory: '选择 Agent 会话目录',
    selectAgentLogOrSqlite: '选择 Agent 会话日志或 SQLite 文件',
    unableToLoadDashboard: '无法加载面板。',
    unableToInitialize: '无法初始化本地用量监控。',
  },
} as const;

type Role = 'main' | 'dock';

function trusted(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent, role: Role) {
  const sender = role === 'main' ? mainWindow?.webContents : dock?.contents;
  return isTrustedFrame(event, sender, page);
}

function handle(
  channel: string,
  action: (...args: unknown[]) => unknown,
  role: Role = 'main',
): void {
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    if (!trusted(event, role)) throw new Error('Untrusted renderer.');
    try {
      return await action(...args);
    } catch {
      // Electron logs rejected handler errors and forwards their messages to the renderer.
      throw new Error('Local usage operation failed.');
    }
  });
}

function registerIpcHandlers(application: ApplicationRuntime): void {
  ipcMain.on('app:set-appearance', (event, input: unknown) => {
    if (!trusted(event, 'main')) return;
    const parsed = AppearanceSchema.safeParse(input);
    if (parsed.success) {
      language = parsed.data.language;
      dock?.setAppearance(parsed.data);
    }
  });
  ipcMain.on('dock:open', (event) => {
    if (trusted(event, 'main')) dock?.open();
  });
  ipcMain.on('dock:ready', (event) => {
    if (trusted(event, 'dock')) dock?.publish();
  });
  ipcMain.on('dock:command', (event, input: unknown) => {
    if (!trusted(event, 'dock')) return;
    const command = DockCommandSchema.safeParse(input);
    if (command.success) dock?.command(command.data);
  });
  handle(
    'dashboard:get-dock-summary',
    async (refresh: unknown = false) => {
      if (z.boolean().parse(refresh)) await application.refresh();
      return DockSummarySchema.parse(application.dockSummary());
    },
    'dock',
  );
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
      title: dialogCopy[language].exportUsageMetadata,
      defaultPath: join(app.getPath('documents'), `usage-monitor-${preset}-${date}.csv`),
      filters: [{ name: dialogCopy[language].csvFiles, extensions: ['csv'] }],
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
  handle('sources:pick-path', async (kind: unknown) => {
    const parsedKind = PickSourcePathKindSchema.parse(kind);
    const result = await dialog.showOpenDialog({
      title:
        parsedKind === 'directory'
          ? dialogCopy[language].selectAgentDirectory
          : dialogCopy[language].selectAgentLogOrSqlite,
      properties: [parsedKind === 'directory' ? 'openDirectory' : 'openFile'],
    });
    const selected = result.canceled ? null : (result.filePaths[0] ?? null);
    if (!selected || !isLocalWorkspace(selected)) {
      return PickSourcePathResultSchema.parse({ canceled: true, path: null, displayPath: null });
    }
    return PickSourcePathResultSchema.parse({
      canceled: false,
      path: selected,
      displayPath: displayPath(selected, homedir()),
    });
  });
  handle('sources:add', async (input: unknown, range: unknown) => {
    const parsedInput = AddCustomSourceInputSchema.parse(input);
    const preset = RangePresetSchema.parse(range);
    return DashboardOverviewSchema.parse(await application.addCustomSource(parsedInput, preset));
  });
  handle('sources:remove', async (id: unknown, range: unknown) => {
    const parsedId = AgentClientIdSchema.parse(id);
    const preset = RangePresetSchema.parse(range);
    return DashboardOverviewSchema.parse(await application.removeCustomSource(parsedId, preset));
  });
}

function loadRenderer(window: BrowserWindow) {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-redirect', (event) => event.preventDefault());
  return window.loadURL(page);
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    icon,
    backgroundColor: '#0c1017',
    autoHideMenuBar: true,
    webPreferences: securePreferences(),
  });

  mainWindow = window;
  dock = new DockController(window, icon, loadRenderer, { language, theme: 'pixel' });
  window.once('closed', () => {
    mainWindow = null;
    dock?.dispose();
    dock = null;
  });
  window.once('ready-to-show', () => window.show());
  void loadRenderer(window).catch(() => {
    dialog.showErrorBox('Personal Usage Monitor', dialogCopy[language].unableToLoadDashboard);
    app.quit();
  });

  return window;
}

app
  .whenReady()
  .then(async () => {
    language = app.getLocale().toLowerCase().startsWith('zh') ? 'zh' : 'en';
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
    dialog.showErrorBox('Personal Usage Monitor', dialogCopy[language].unableToInitialize);
    app.quit();
  });

app.on('before-quit', () => dock?.dispose());

app.on('window-all-closed', () => {
  if (stopping) return;
  stopping = true;
  void runtime?.stop().then(
    () => app.quit(),
    () => app.quit(),
  );
});
