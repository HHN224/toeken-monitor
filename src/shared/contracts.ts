import { z } from 'zod';

import type { DashboardOverview, RangePreset } from './dashboard';
import type { DeleteResult, ExportResult } from './data-management';

export const agentClientIds = [
  'opencode',
  'pi',
  'claude-code',
  'codex',
  'deepseek-harness',
  'antigravity',
] as const;

export const AgentClientIdSchema = z.enum(agentClientIds);
export type AgentClientId = z.infer<typeof AgentClientIdSchema>;

export const CollectorAvailabilitySchema = z.enum(['available', 'missing', 'unsupported', 'error']);
export type CollectorAvailability = z.infer<typeof CollectorAvailabilitySchema>;

export const CollectorStatusSchema = z.object({
  id: AgentClientIdSchema,
  availability: CollectorAvailabilitySchema,
  lastSuccessfulSyncAt: z.string().datetime().nullable(),
  message: z.string().nullable(),
});
export type CollectorStatus = z.infer<typeof CollectorStatusSchema>;

export const BootstrapStateSchema = z.object({
  appVersion: z.string(),
  platform: z.literal('win32'),
  databaseReady: z.boolean(),
  collectors: z.array(CollectorStatusSchema),
});
export type BootstrapState = z.infer<typeof BootstrapStateSchema>;

export interface UsageMonitorApi {
  getBootstrapState(): Promise<BootstrapState>;
  getOverview(range: RangePreset): Promise<DashboardOverview>;
  refresh(range: RangePreset): Promise<DashboardOverview>;
  exportCsv(range: RangePreset): Promise<ExportResult>;
  deleteImportedUsage(): Promise<DeleteResult>;
}
