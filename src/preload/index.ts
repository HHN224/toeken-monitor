import { contextBridge, ipcRenderer } from 'electron';

import {
  BootstrapStateSchema,
  type BootstrapState,
  type UsageMonitorApi,
} from '../shared/contracts';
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
};

contextBridge.exposeInMainWorld('usageMonitor', api);
