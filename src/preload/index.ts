import { contextBridge, ipcRenderer } from 'electron';

import {
  AddCustomSourceInputSchema,
  AgentClientIdSchema,
  BootstrapStateSchema,
  LanguageSchema,
  PickSourcePathKindSchema,
  PickSourcePathResultSchema,
  type AddCustomSourceInput,
  type AgentClientId,
  type BootstrapState,
  type Language,
  type PickSourcePathKind,
  type PickSourcePathResult,
  type UsageMonitorApi,
} from '../shared/contracts';
import {
  DeleteResultSchema,
  ExportResultSchema,
  type DeleteResult,
  type ExportResult,
} from '../shared/data-management';
import {
  DashboardOverviewSchema,
  RangePresetSchema,
  type DashboardOverview,
  type RangePreset,
} from '../shared/dashboard';

const api: UsageMonitorApi = {
  async getBootstrapState(): Promise<BootstrapState> {
    const result: unknown = await ipcRenderer.invoke('app:get-bootstrap-state');
    return BootstrapStateSchema.parse(result);
  },

  setLanguage(language: Language): void {
    ipcRenderer.send('app:set-language', LanguageSchema.parse(language));
  },

  async getOverview(range: RangePreset): Promise<DashboardOverview> {
    const result: unknown = await ipcRenderer.invoke(
      'dashboard:get-overview',
      RangePresetSchema.parse(range),
    );
    return DashboardOverviewSchema.parse(result);
  },

  async refresh(range: RangePreset): Promise<DashboardOverview> {
    const result: unknown = await ipcRenderer.invoke(
      'usage:refresh',
      RangePresetSchema.parse(range),
    );
    return DashboardOverviewSchema.parse(result);
  },

  async exportCsv(range: RangePreset): Promise<ExportResult> {
    const result: unknown = await ipcRenderer.invoke(
      'usage:export',
      RangePresetSchema.parse(range),
    );
    return ExportResultSchema.parse(result);
  },

  async deleteImportedUsage(): Promise<DeleteResult> {
    const result: unknown = await ipcRenderer.invoke('usage:delete-imported');
    return DeleteResultSchema.parse(result);
  },

  async pickSourcePath(kind: PickSourcePathKind): Promise<PickSourcePathResult> {
    const result: unknown = await ipcRenderer.invoke(
      'sources:pick-path',
      PickSourcePathKindSchema.parse(kind),
    );
    return PickSourcePathResultSchema.parse(result);
  },

  async addCustomSource(
    input: AddCustomSourceInput,
    range: RangePreset,
  ): Promise<DashboardOverview> {
    const result: unknown = await ipcRenderer.invoke(
      'sources:add',
      AddCustomSourceInputSchema.parse(input),
      RangePresetSchema.parse(range),
    );
    return DashboardOverviewSchema.parse(result);
  },

  async removeCustomSource(id: AgentClientId, range: RangePreset): Promise<DashboardOverview> {
    const result: unknown = await ipcRenderer.invoke(
      'sources:remove',
      AgentClientIdSchema.parse(id),
      RangePresetSchema.parse(range),
    );
    return DashboardOverviewSchema.parse(result);
  },
};

if (process.isMainFrame) contextBridge.exposeInMainWorld('usageMonitor', api);
