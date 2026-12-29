/// <reference types="vite/client" />

import type { UsageMonitorApi } from '../../shared/contracts';

import type { EdgeDockApi } from '../../shared/dock';

declare global {
  interface Window {
    edgeDock?: EdgeDockApi;
    usageMonitor: UsageMonitorApi;
  }
}

export {};
