import type { DatabaseSync } from 'node:sqlite';

import { priceCatalog, type CatalogEntry } from './catalog';

interface PriceableEventRow {
  id: string;
  uncached_input_tokens: number | null;
  uncached_input_status: string;
  cache_read_tokens: number | null;
  cache_read_status: string;
  cache_write_tokens: number | null;
  cache_write_status: string;
  output_tokens: number | null;
  output_status: string;
}

export class PricingService {
  public constructor(private readonly database: DatabaseSync) {}

  public applyCatalog(): void {
    this.database.exec('BEGIN IMMEDIATE;');
    try {
      this.seedCatalog();
      this.resetPricingStates();
      for (const entry of priceCatalog) this.priceEntry(entry);
      this.database.exec('COMMIT;');
    } catch (error) {
      this.database.exec('ROLLBACK;');
      throw error;
    }
  }

  private seedCatalog(): void {
    for (const entry of priceCatalog) {
      const canonicalId = canonicalModelId(entry);
      this.database
        .prepare(
          `INSERT OR IGNORE INTO canonical_model (
             id, provider, model, display_name, created_at
           ) VALUES (?, ?, ?, ?, ?)`,
        )
        .run(canonicalId, entry.provider, entry.model, entry.displayName, entry.effectiveFrom);

      this.database
        .prepare(
          `INSERT OR IGNORE INTO price_entry (
             id,
             canonical_model_id,
             catalog_version,
             effective_from,
             effective_to,
             uncached_input_microusd_per_million,
             cache_read_microusd_per_million,
             cache_write_microusd_per_million,
             output_microusd_per_million
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          entry.id,
          canonicalId,
          entry.catalogVersion,
          entry.effectiveFrom,
          entry.effectiveTo,
          entry.uncachedInputMicrousdPerMillion,
          entry.cacheReadMicrousdPerMillion,
          entry.cacheWriteMicrousdPerMillion,
          entry.outputMicrousdPerMillion,
        );

      const observedRows = this.database
        .prepare(
          `SELECT id,
                  provider,
                  model
             FROM observed_model`,
        )
        .all() as Array<{ id: string; provider: string | null; model: string | null }>;

      for (const observed of observedRows) {
        if (!observedModelMatches(observed.provider, observed.model, entry)) continue;
        this.database
          .prepare(
            `INSERT OR IGNORE INTO model_mapping (
               observed_model_id,
               canonical_model_id,
               mapping_version,
               effective_from,
               effective_to
             ) VALUES (?, ?, ?, ?, ?)`,
          )
          .run(
            observed.id,
            canonicalId,
            entry.catalogVersion,
            entry.effectiveFrom,
            entry.effectiveTo,
          );

        this.database
          .prepare(
            `UPDATE usage_event
                SET canonical_model_id = ?
              WHERE observed_model_id = ?
                AND occurred_at_utc >= ?
                AND (? IS NULL OR occurred_at_utc < ?)`,
          )
          .run(canonicalId, observed.id, entry.effectiveFrom, entry.effectiveTo, entry.effectiveTo);
      }
    }
  }

  private resetPricingStates(): void {
    this.database.exec(`
      UPDATE usage_event
         SET api_equivalent_cost_microusd = NULL,
             price_entry_id = NULL,
             price_status = CASE
               WHEN normalization_status IN ('partial', 'invalid') THEN 'partial_usage'
               WHEN canonical_model_id IS NULL THEN 'unknown_model'
               ELSE 'unknown_price'
             END;
    `);
  }

  private priceEntry(entry: CatalogEntry): void {
    const rows = this.database
      .prepare(
        `SELECT id,
                uncached_input_tokens,
                uncached_input_status,
                cache_read_tokens,
                cache_read_status,
                cache_write_tokens,
                cache_write_status,
                output_tokens,
                output_status
           FROM usage_event
          WHERE canonical_model_id = ?
            AND occurred_at_utc >= ?
            AND (? IS NULL OR occurred_at_utc < ?)
            AND normalization_status NOT IN ('partial', 'invalid')`,
      )
      .all(
        canonicalModelId(entry),
        entry.effectiveFrom,
        entry.effectiveTo,
        entry.effectiveTo,
      ) as unknown as PriceableEventRow[];

    const update = this.database.prepare(
      `UPDATE usage_event
          SET api_equivalent_cost_microusd = ?,
              price_entry_id = ?,
              price_status = ?
        WHERE id = ?`,
    );

    for (const row of rows) {
      const cost = calculateCost(row, entry);
      update.run(
        cost,
        cost === null ? null : entry.id,
        cost === null ? 'unknown_price' : 'priced',
        row.id,
      );
    }
  }
}

function canonicalModelId(entry: CatalogEntry): string {
  return `canonical:${entry.provider}:${entry.model}`;
}

/**
 * Match an observed (provider, model) pair against a catalog entry. The model
 * id is treated as the authoritative identity: an exact id match, or an id that
 * carries the catalog provider path prefix and ends on the catalog model as its
 * own path segment (e.g. `deepseek/deepseek-v4-pro` reported by a DSH gateway
 * such as `commandcode`), is accepted regardless of the gateway label. A longer
 * id that merely contains the catalog model as a suffix is rejected. This keeps
 * pricing robust across DSH entry points
 * (`deepseek-official`, `commandcode`, `opencode-go`) that all report the same
 * authentic DeepSeek models under different provider labels.
 */
function observedModelMatches(
  _observedProvider: string | null,
  observedModel: string | null,
  entry: CatalogEntry,
): boolean {
  if (!observedModel) return false;
  if (observedModel === entry.model || entry.modelAliases?.includes(observedModel)) return true;
  const prefix = `${entry.provider}/`;
  if (!observedModel.startsWith(prefix)) return false;
  const modelPath = observedModel.slice(prefix.length);
  return modelPath === entry.model || modelPath.endsWith(`/${entry.model}`);
}

function calculateCost(row: PriceableEventRow, entry: CatalogEntry): number | null {
  const uncachedInput = categoryCost(
    row.uncached_input_tokens,
    row.uncached_input_status,
    entry.uncachedInputMicrousdPerMillion,
  );
  const cacheRead = categoryCost(
    row.cache_read_tokens,
    row.cache_read_status,
    entry.cacheReadMicrousdPerMillion,
  );
  const cacheWrite = categoryCost(
    row.cache_write_tokens,
    row.cache_write_status,
    entry.cacheWriteMicrousdPerMillion,
  );
  const output = categoryCost(row.output_tokens, row.output_status, entry.outputMicrousdPerMillion);
  if ([uncachedInput, cacheRead, cacheWrite, output].some((value) => value === null)) {
    return null;
  }

  const inputTokens =
    (row.uncached_input_tokens ?? 0) + (row.cache_read_tokens ?? 0) + (row.cache_write_tokens ?? 0);
  const longContext =
    entry.longContextThreshold !== null && inputTokens > entry.longContextThreshold;
  const inputCost = (uncachedInput ?? 0) + (cacheRead ?? 0) + (cacheWrite ?? 0);
  return Math.round(
    inputCost * (longContext ? entry.longInputMultiplier : 1) +
      (output ?? 0) * (longContext ? entry.longOutputMultiplier : 1),
  );
}

function categoryCost(
  tokens: number | null,
  status: string,
  rateMicrousdPerMillion: number | null,
): number | null {
  if (status === 'not_applicable') return 0;
  if (status !== 'known' || tokens === null) return null;
  if (tokens === 0) return 0;
  if (rateMicrousdPerMillion === null) return null;
  return (tokens * rateMicrousdPerMillion) / 1_000_000;
}
