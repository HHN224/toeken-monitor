import { z } from 'zod';

export const ExportResultSchema = z.object({
  canceled: z.boolean(),
  rows: z.number().int().nonnegative(),
  fileName: z.string().nullable(),
});
export type ExportResult = z.infer<typeof ExportResultSchema>;

export const DeleteResultSchema = z.object({
  deletedUsageEvents: z.number().int().nonnegative(),
});
export type DeleteResult = z.infer<typeof DeleteResultSchema>;
