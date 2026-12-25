import type { DatabaseSync } from 'node:sqlite';

import type { WorkspaceAttribution } from '../attribution/project-resolver';
import type { SourceUsageSample } from '../domain/source-usage';
import { normalizeTokenObservation, type TokenQuantity } from '../domain/token-normalization';
import { type IdentityHasher } from '../security/identity-hasher';
import { displayPath, modelLabel, projectLabel } from '../security/privacy';

export class UsageRepository {
  public constructor(
    private readonly database: DatabaseSync,
    private readonly hasher: IdentityHasher,
  ) {}

  public insert(sample: SourceUsageSample, attribution: WorkspaceAttribution | null): boolean {
    const now = new Date().toISOString();
    const normalized = normalizeTokenObservation(sample.tokenObservation);
    const sourceFingerprint = this.hasher.hash(
      'source-record',
      sample.client,
      sample.sourceLocator,
      sample.sourceRecordId,
    );
    const sourceSessionHash = this.hasher.hash(
      'source-session',
      sample.client,
      sample.sourceLocator,
      sample.sourceSessionId,
    );

    if (attribution) this.upsertAttribution(attribution, now);
    const observedModelId = this.upsertObservedModel(
      modelLabel(sample.observedProvider),
      modelLabel(sample.observedModel),
      now,
    );

    const result = this.database
      .prepare(
        `INSERT OR IGNORE INTO usage_event (
           id,
           source_fingerprint,
           client,
           source_session_hash,
           occurred_at_utc,
           workspace_id,
           observed_model_id,
           canonical_model_id,
           uncached_input_tokens,
           uncached_input_status,
           cache_read_tokens,
           cache_read_status,
           cache_write_tokens,
           cache_write_status,
           output_tokens,
           output_status,
           reasoning_output_tokens,
           reasoning_output_status,
           reported_total_tokens,
           normalized_total_tokens,
           normalization_status,
           allowlisted_usage_json,
           api_equivalent_cost_microusd,
           price_entry_id,
           price_status,
           source_presence,
           inserted_at
         ) VALUES (
           :id,
           :sourceFingerprint,
           :client,
           :sourceSessionHash,
           :occurredAtUtc,
           :workspaceId,
           :observedModelId,
           NULL,
           :uncachedInputTokens,
           :uncachedInputStatus,
           :cacheReadTokens,
           :cacheReadStatus,
           :cacheWriteTokens,
           :cacheWriteStatus,
           :outputTokens,
           :outputStatus,
           :reasoningOutputTokens,
           :reasoningOutputStatus,
           :reportedTotalTokens,
           :normalizedTotalTokens,
           :normalizationStatus,
           :allowlistedUsageJson,
           NULL,
           NULL,
           :priceStatus,
           'present',
           :insertedAt
         )`,
      )
      .run({
        id: sourceFingerprint,
        sourceFingerprint,
        client: sample.client,
        sourceSessionHash,
        occurredAtUtc: sample.occurredAtUtc,
        workspaceId: attribution?.workspaceId ?? null,
        observedModelId,
        uncachedInputTokens: storedValue(normalized.uncachedInput),
        uncachedInputStatus: normalized.uncachedInput.status,
        cacheReadTokens: storedValue(normalized.cacheRead),
        cacheReadStatus: normalized.cacheRead.status,
        cacheWriteTokens: storedValue(normalized.cacheWrite),
        cacheWriteStatus: normalized.cacheWrite.status,
        outputTokens: storedValue(normalized.output),
        outputStatus: normalized.output.status,
        reasoningOutputTokens: storedValue(normalized.reasoningOutputDetail),
        reasoningOutputStatus: normalized.reasoningOutputDetail.status,
        reportedTotalTokens: normalized.reportedTotal,
        normalizedTotalTokens: normalized.normalizedTotal,
        normalizationStatus: normalized.status,
        allowlistedUsageJson: JSON.stringify(sample.allowlistedUsage),
        priceStatus: observedModelId ? 'unknown_model' : 'unknown_model',
        insertedAt: now,
      });

    return Number(result.changes) > 0;
  }

  private upsertAttribution(attribution: WorkspaceAttribution, now: string): void {
    this.database
      .prepare(
        `INSERT INTO project (
           id, identity_hash, name, identity_kind, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (identity_hash) DO UPDATE SET
           name = excluded.name,
           updated_at = excluded.updated_at`,
      )
      .run(
        attribution.projectId,
        attribution.projectIdentityHash,
        projectLabel(attribution.projectName),
        attribution.projectIdentityKind,
        now,
        now,
      );

    this.database
      .prepare(
        `INSERT INTO workspace (
           id, project_id, path_hash, display_path, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (path_hash) DO UPDATE SET
           project_id = excluded.project_id,
           display_path = excluded.display_path,
           updated_at = excluded.updated_at`,
      )
      .run(
        attribution.workspaceId,
        attribution.projectId,
        attribution.workspacePathHash,
        displayPath(attribution.workspaceDisplayPath),
        now,
        now,
      );
  }

  private upsertObservedModel(
    provider: string | null,
    model: string | null,
    now: string,
  ): string | null {
    if (!provider && !model) return null;
    const identityHash = this.hasher.hash('observed-model', provider, model);
    const id = this.hasher.hash('observed-model-id', identityHash);
    this.database
      .prepare(
        `INSERT OR IGNORE INTO observed_model (
           id, provider, model, identity_hash, created_at
         ) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, provider, model, identityHash, now);
    return id;
  }
}

function storedValue(quantity: TokenQuantity): number | null {
  return quantity.status === 'known' ? quantity.value : null;
}
