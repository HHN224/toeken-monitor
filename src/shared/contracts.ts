import type { Appearance } from './dock';
import { z } from 'zod';

import type { DashboardOverview, RangePreset } from './dashboard';
import type { DeleteResult, ExportResult } from './data-management';

export const LanguageSchema = z.enum(['en', 'zh']);
export type Language = z.infer<typeof LanguageSchema>;

export const agentClientIds = [
  'opencode',
  'pi',
  'claude-code',
  'codex',
  'deepseek-harness',
  'antigravity',
] as const;

export type BuiltinAgentClientId = (typeof agentClientIds)[number];

export const AgentClientIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_-]*$/);
export type AgentClientId = z.infer<typeof AgentClientIdSchema>;

export const SourceFormatSchema = z.enum([
  'generic-jsonl',
  'codex-jsonl',
  'claude-jsonl',
  'pi-jsonl',
  'antigravity-dir',
  'dsh-zstd',
  'opencode-sqlite',
]);
export type SourceFormat = z.infer<typeof SourceFormatSchema>;

export const ClientDescriptorSchema = z.object({
  id: AgentClientIdSchema,
  label: z.string().min(1).max(48),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  format: SourceFormatSchema,
  builtin: z.boolean(),
  displayLocation: z.string().nullable(),
});
export type ClientDescriptor = z.infer<typeof ClientDescriptorSchema>;

export const AddCustomSourceInputSchema = z.object({
  label: z.string().trim().min(1).max(48),
  format: SourceFormatSchema,
  location: z.string().trim().min(1).max(512),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type AddCustomSourceInput = z.infer<typeof AddCustomSourceInputSchema>;

export const PickSourcePathKindSchema = z.enum(['directory', 'file']);
export type PickSourcePathKind = z.infer<typeof PickSourcePathKindSchema>;

export const PickSourcePathResultSchema = z.object({
  canceled: z.boolean(),
  path: z.string().nullable(),
  displayPath: z.string().nullable(),
});
export type PickSourcePathResult = z.infer<typeof PickSourcePathResultSchema>;

export const builtinClients: readonly ClientDescriptor[] = [
  {
    id: 'opencode',
    label: 'OpenCode',
    color: '#55d6ae',
    format: 'opencode-sqlite',
    builtin: true,
    displayLocation: '~/.local/share/opencode/opencode.db',
  },
  {
    id: 'pi',
    label: 'Pi Agent',
    color: '#f2b86b',
    format: 'pi-jsonl',
    builtin: true,
    displayLocation: '~/.pi/agent/sessions',
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    color: '#c78cff',
    format: 'claude-jsonl',
    builtin: true,
    displayLocation: '~/.claude/projects',
  },
  {
    id: 'codex',
    label: 'Codex',
    color: '#8ba5ff',
    format: 'codex-jsonl',
    builtin: true,
    displayLocation: '~/.codex/sessions',
  },
  {
    id: 'deepseek-harness',
    label: 'DeepSeek Harness',
    color: '#4dabf7',
    format: 'dsh-zstd',
    builtin: true,
    displayLocation: '~/.dsh/sessions',
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    color: '#f47d99',
    format: 'antigravity-dir',
    builtin: true,
    displayLocation: '~/.gemini/antigravity/brain',
  },
];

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
  clients: z.array(ClientDescriptorSchema).optional(),
});
export type BootstrapState = z.infer<typeof BootstrapStateSchema>;

export interface UsageMonitorApi {
  getBootstrapState(): Promise<BootstrapState>;
  setAppearance(appearance: Appearance): void;
  openDock(): void;
  getOverview(range: RangePreset): Promise<DashboardOverview>;
  refresh(range: RangePreset): Promise<DashboardOverview>;
  exportCsv(range: RangePreset): Promise<ExportResult>;
  deleteImportedUsage(): Promise<DeleteResult>;
  pickSourcePath?(kind: PickSourcePathKind): Promise<PickSourcePathResult>;
  addCustomSource?(input: AddCustomSourceInput, range: RangePreset): Promise<DashboardOverview>;
  removeCustomSource?(id: AgentClientId, range: RangePreset): Promise<DashboardOverview>;
}
