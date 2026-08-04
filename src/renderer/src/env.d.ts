/// <reference types="vite/client" />

import type { UsageMonitorApi } from '../../shared/contracts';

declare global {
  interface Window {
    usageMonitor: UsageMonitorApi;
  }
}

export {};
