import type { DatabaseSync } from 'node:sqlite';

import type { DeleteResult } from '../../shared/data-management';
import type { RangePreset } from '../../shared/dashboard';
import { startOfRange } from '../dashboard/dashboard-query';
import { displayPath, modelLabel, projectLabel } from '../security/privacy';

export interface CsvExport {
  contents: string;
  rows: number;
}

const headers = [
  'occurred_at_utc',
  'client',
  'project',
  'workspace',
  'provider',
  'observed_model',
  'canonical_model',
  'uncached_input_tokens',
  'cache_read_tokens',
  'cache_write_tokens',
  'output_tokens',
  'reasoning_output_tokens',
  'reported_total_tokens',
  'normalized_total_tokens',
  'normalization_status',
  'api_equivalent_cost_usd',
  'price_status',
] as const;

export class DataManagementService {
  public constructor(private readonly database: DatabaseSync) {}

  public exportCsv(range: RangePreset): CsvExport {
    const start = startOfRange(range);
    const filter = start ? 'WHERE usage_event.occurred_at_utc >= ?' : '';
    const parameters = start ? [start] : [];
    const rows = this.database
      .prepare(
        `SELECT usage_event.occurred_at_utc,
                usage_event.client,
                project.name AS project,
                workspace.display_path AS workspace,
                COALESCE(canonical_model.provider, observed_model.provider) AS provider,
                observed_model.model AS observed_model,
                canonical_model.display_name AS canonical_model,
                usage_event.uncached_input_tokens,
                usage_event.cache_read_tokens,
                usage_event.cache_write_tokens,
                usage_event.output_tokens,
                usage_event.reasoning_output_tokens,
                usage_event.reported_total_tokens,
                usage_event.normalized_total_tokens,
                usage_event.normalization_status,
                usage_event.api_equivalent_cost_microusd,
                usage_event.price_status
           FROM usage_event
           LEFT JOIN workspace ON workspace.id = usage_event.workspace_id
           LEFT JOIN project ON project.id = workspace.project_id
           LEFT JOIN observed_model ON observed_model.id = usage_event.observed_model_id
           LEFT JOIN canonical_model ON canonical_model.id = usage_event.canonical_model_id
           ${filter}
          ORDER BY usage_event.occurred_at_utc, usage_event.id`,
      )
      .all(...parameters) as Array<Record<string, unknown>>;

    const lines = [headers.join(',')];
    for (const row of rows) {
      lines.push(
        headers
          .map((header) => {
            if (header === 'api_equivalent_cost_usd') {
              const value = row.api_equivalent_cost_microusd;
              return value === null || value === undefined
                ? ''
                : csvCell((Number(value) / 1_000_000).toFixed(6));
            }
            const value = row[header];
            if (typeof value === 'string') {
              if (header === 'workspace') return csvCell(displayPath(value));
              if (header === 'project') return csvCell(projectLabel(value));
              if (header === 'observed_model' || header === 'provider')
                return csvCell(modelLabel(value));
            }
            return csvCell(value);
          })
          .join(','),
      );
    }

    return { contents: `\uFEFF${lines.join('\r\n')}\r\n`, rows: rows.length };
  }

  public deleteImportedUsage(): DeleteResult {
    this.database.exec('BEGIN IMMEDIATE;');
    try {
      const deletion = this.database.prepare('DELETE FROM usage_event').run();
      this.database.exec(`
        DELETE FROM model_mapping;
        DELETE FROM observed_model;
        DELETE FROM workspace;
        DELETE FROM project;
      `);
      this.database.exec('COMMIT;');
      return { deletedUsageEvents: Number(deletion.changes) };
    } catch (error) {
      this.database.exec('ROLLBACK;');
      throw error;
    }
  }
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
