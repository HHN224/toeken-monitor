import { contextBridge, ipcRenderer } from 'electron';

import {
  BootstrapStateSchema,
  type BootstrapState,
  type UsageMonitorApi,
} from '../shared/contracts';

const api: UsageMonitorApi = {
  async getBootstrapState(): Promise<BootstrapState> {
    const result: unknown = await ipcRenderer.invoke('app:get-bootstrap-state');
    return BootstrapStateSchema.parse(result);
  },
};

contextBridge.exposeInMainWorld('usageMonitor', api);
