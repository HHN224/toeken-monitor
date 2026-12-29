import { z } from 'zod';
import { AgentClientIdSchema, LanguageSchema } from './contracts';

export const AppearanceSchema = z.object({
  language: LanguageSchema,
  theme: z.enum(['pixel', 'classic']),
});
export type Appearance = z.infer<typeof AppearanceSchema>;

export const DockOptionsSchema = z.strictObject({
  month: z.boolean().default(false),
  cost: z.boolean().default(false),
  cache: z.boolean().default(false),
  events: z.boolean().default(false),
  agents: z.boolean().default(false),
  autoCollapseOnBlur: z.boolean().default(true),
});
export type DockOptions = z.infer<typeof DockOptionsSchema>;

export const DockPreferencesSchema = z.object({
  edge: z.enum(['left', 'right']).default('right'),
  yRatio: z.number().min(0).max(1).default(0.5),
  displayId: z.int().optional(),
  expanded: z.boolean().default(true),
  options: DockOptionsSchema.prefault({}),
});
export type DockPreferences = z.infer<typeof DockPreferencesSchema>;

export const DockStateSchema = DockPreferencesSchema.pick({
  edge: true,
  expanded: true,
  options: true,
}).extend(AppearanceSchema.shape);
export type DockState = z.infer<typeof DockStateSchema>;

export const DockCommandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('expand') }),
  z.strictObject({ type: z.literal('collapse') }),
  z.strictObject({ type: z.literal('restore') }),
  z.strictObject({
    type: z.literal('option'),
    key: DockOptionsSchema.keyof(),
    enabled: z.boolean(),
  }),
  z.strictObject({ type: z.literal('drag'), phase: z.enum(['start', 'move', 'end']) }),
]);
export type DockCommand = z.infer<typeof DockCommandSchema>;

const period = z.object({
  tokens: z.int().nonnegative(),
  events: z.int().nonnegative(),
  costMicrousd: z.int().nonnegative().nullable(),
  cacheRate: z.number().min(0).max(1).nullable(),
});
export const DockSummarySchema = z.object({
  today: period,
  week: period.extend({
    agents: z
      .array(
        z.object({
          id: AgentClientIdSchema,
          label: z.string().min(1).max(64),
          color: z.string().regex(/^#[0-9a-f]{6}$/i),
          tokens: z.int().nonnegative(),
        }),
      )
      .max(4),
  }),
  month: period,
});
export type DockSummary = z.infer<typeof DockSummarySchema>;

export interface EdgeDockApi {
  subscribe(listener: (state: DockState) => void): () => void;
  command(input: DockCommand): void;
  getSummary(refresh?: boolean): Promise<DockSummary>;
}
