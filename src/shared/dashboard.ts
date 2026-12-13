import { z } from 'zod';

import { AgentClientIdSchema, CollectorStatusSchema } from './contracts';

export const RangePresetSchema = z.enum(['today', '7d', '30d', 'all']);
export type RangePreset = z.infer<typeof RangePresetSchema>;

export const TrendGranularitySchema = z.enum(['minute', 'day']);
export type TrendGranularity = z.infer<typeof TrendGranularitySchema>;

export const TokenBreakdownSchema = z.object({
  uncachedInput: z.number().nonnegative(),
  cacheRead: z.number().nonnegative(),
  cacheWrite: z.number().nonnegative(),
  output: z.number().nonnegative(),
});
export type TokenBreakdown = z.infer<typeof TokenBreakdownSchema>;

export const ClientCacheEfficiencyRowSchema = z.object({
  id: AgentClientIdSchema,
  measuredEvents: z.number().int().nonnegative(),
  cacheReadTokens: z.number().nonnegative(),
  uncachedInputTokens: z.number().nonnegative(),
});
export type ClientCacheEfficiencyRow = z.infer<typeof ClientCacheEfficiencyRowSchema>;

export const ModelCacheEfficiencyRowSchema = z.object({
  id: z.string(),
  client: AgentClientIdSchema,
  name: z.string(),
  provider: z.string().nullable(),
  measuredEvents: z.number().int().nonnegative(),
  cacheReadTokens: z.number().nonnegative(),
  uncachedInputTokens: z.number().nonnegative(),
});
export type ModelCacheEfficiencyRow = z.infer<typeof ModelCacheEfficiencyRowSchema>;

export const CacheEfficiencySchema = z.object({
  measuredEvents: z.number().int().nonnegative(),
  cacheReadTokens: z.number().nonnegative(),
  uncachedInputTokens: z.number().nonnegative(),
  byClient: z.array(ClientCacheEfficiencyRowSchema),
  byModel: z.array(ModelCacheEfficiencyRowSchema),
});
export type CacheEfficiency = z.infer<typeof CacheEfficiencySchema>;

export const ClientBreakdownRowSchema = z.object({
  id: AgentClientIdSchema,
  events: z.number().int().nonnegative(),
  tokens: z.number().nonnegative(),
  costMicrousd: z.number().int().nonnegative(),
  pricedEvents: z.number().int().nonnegative(),
});
export type ClientBreakdownRow = z.infer<typeof ClientBreakdownRowSchema>;

export const NamedBreakdownRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  detail: z.string().nullable(),
  events: z.number().int().nonnegative(),
  tokens: z.number().nonnegative(),
  costMicrousd: z.number().int().nonnegative(),
});
export type NamedBreakdownRow = z.infer<typeof NamedBreakdownRowSchema>;

export const ClientTokenBreakdownSchema = z.object({
  opencode: z.number().nonnegative(),
  pi: z.number().nonnegative(),
  'claude-code': z.number().nonnegative(),
  codex: z.number().nonnegative(),
  'deepseek-harness': z.number().nonnegative(),
  antigravity: z.number().nonnegative(),
});
export type ClientTokenBreakdown = z.infer<typeof ClientTokenBreakdownSchema>;

export const TrendPointSchema = z.object({
  date: z.string(),
  tokens: z.number().nonnegative(),
  trendTokens: z.number().nonnegative(),
  tokensByClient: ClientTokenBreakdownSchema,
  trendTokensByClient: ClientTokenBreakdownSchema,
  costMicrousd: z.number().int().nonnegative(),
});
export type TrendPoint = z.infer<typeof TrendPointSchema>;

export const RecentSessionSchema = z.object({
  id: z.string(),
  client: AgentClientIdSchema,
  project: z.string().nullable(),
  model: z.string().nullable(),
  lastEventAt: z.string(),
  events: z.number().int().nonnegative(),
  tokens: z.number().nonnegative(),
});
export type RecentSession = z.infer<typeof RecentSessionSchema>;

export const DashboardOverviewSchema = z.object({
  range: RangePresetSchema,
  timeZone: z.string(),
  generatedAt: z.string().datetime(),
  lastSuccessfulSyncAt: z.string().datetime().nullable(),
  totals: z.object({
    events: z.number().int().nonnegative(),
    normalizedEvents: z.number().int().nonnegative(),
    normalizedTokens: z.number().nonnegative(),
    pricedEvents: z.number().int().nonnegative(),
    apiEquivalentCostMicrousd: z.number().int().nonnegative(),
  }),
  tokens: TokenBreakdownSchema,
  cacheEfficiency: CacheEfficiencySchema,
  collectors: z.array(CollectorStatusSchema),
  byClient: z.array(ClientBreakdownRowSchema),
  byProject: z.array(NamedBreakdownRowSchema),
  byModel: z.array(NamedBreakdownRowSchema),
  trendGranularity: TrendGranularitySchema,
  trend: z.array(TrendPointSchema),
  recentSessions: z.array(RecentSessionSchema),
});
export type DashboardOverview = z.infer<typeof DashboardOverviewSchema>;
