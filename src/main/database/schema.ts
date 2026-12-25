import type { AgentClientId } from '../../shared/contracts';

const deepSeekClients = ['opencode', 'pi', 'claude-code', 'codex', 'deepseek-harness'] as const;

export interface Migration {
  version: number;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE collector_state (
        client TEXT PRIMARY KEY CHECK (client IN ('opencode', 'pi', 'claude-code', 'codex', 'deepseek-harness')),
        availability TEXT NOT NULL CHECK (availability IN ('available', 'missing', 'unsupported', 'error')),
        source_location_hash TEXT,
        last_successful_sync_at TEXT,
        message TEXT,
        updated_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE ingestion_cursor (
        client TEXT NOT NULL,
        source_location_hash TEXT NOT NULL,
        cursor_json TEXT NOT NULL CHECK (json_valid(cursor_json)),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (client, source_location_hash)
      ) STRICT;

      CREATE TABLE project (
        id TEXT PRIMARY KEY,
        identity_hash TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        identity_kind TEXT NOT NULL CHECK (identity_kind IN ('git', 'directory', 'manual')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE workspace (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES project(id),
        path_hash TEXT NOT NULL UNIQUE,
        display_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE observed_model (
        id TEXT PRIMARY KEY,
        provider TEXT,
        model TEXT,
        identity_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE canonical_model (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        display_name TEXT NOT NULL,
        created_at TEXT NOT NULL
      ) STRICT;

      CREATE TABLE model_mapping (
        observed_model_id TEXT NOT NULL REFERENCES observed_model(id),
        canonical_model_id TEXT NOT NULL REFERENCES canonical_model(id),
        mapping_version INTEGER NOT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT,
        PRIMARY KEY (observed_model_id, mapping_version, effective_from)
      ) STRICT;

      CREATE TABLE price_entry (
        id TEXT PRIMARY KEY,
        canonical_model_id TEXT NOT NULL REFERENCES canonical_model(id),
        catalog_version INTEGER NOT NULL,
        effective_from TEXT NOT NULL,
        effective_to TEXT,
        uncached_input_microusd_per_million INTEGER,
        cache_read_microusd_per_million INTEGER,
        cache_write_microusd_per_million INTEGER,
        output_microusd_per_million INTEGER,
        UNIQUE (canonical_model_id, catalog_version, effective_from)
      ) STRICT;

      CREATE TABLE usage_event (
        id TEXT PRIMARY KEY,
        source_fingerprint TEXT NOT NULL UNIQUE,
        client TEXT NOT NULL CHECK (client IN ('opencode', 'pi', 'claude-code', 'codex', 'deepseek-harness')),
        source_session_hash TEXT NOT NULL,
        occurred_at_utc TEXT NOT NULL,
        workspace_id TEXT REFERENCES workspace(id),
        observed_model_id TEXT REFERENCES observed_model(id),
        canonical_model_id TEXT REFERENCES canonical_model(id),
        uncached_input_tokens INTEGER CHECK (uncached_input_tokens >= 0),
        uncached_input_status TEXT NOT NULL CHECK (uncached_input_status IN ('known', 'not_applicable', 'unknown')),
        cache_read_tokens INTEGER CHECK (cache_read_tokens >= 0),
        cache_read_status TEXT NOT NULL CHECK (cache_read_status IN ('known', 'not_applicable', 'unknown')),
        cache_write_tokens INTEGER CHECK (cache_write_tokens >= 0),
        cache_write_status TEXT NOT NULL CHECK (cache_write_status IN ('known', 'not_applicable', 'unknown')),
        output_tokens INTEGER CHECK (output_tokens >= 0),
        output_status TEXT NOT NULL CHECK (output_status IN ('known', 'not_applicable', 'unknown')),
        reasoning_output_tokens INTEGER CHECK (reasoning_output_tokens >= 0),
        reasoning_output_status TEXT NOT NULL CHECK (reasoning_output_status IN ('known', 'not_applicable', 'unknown')),
        reported_total_tokens INTEGER CHECK (reported_total_tokens >= 0),
        normalized_total_tokens INTEGER CHECK (normalized_total_tokens >= 0),
        normalization_status TEXT NOT NULL CHECK (normalization_status IN ('complete', 'partial', 'discrepant', 'invalid')),
        allowlisted_usage_json TEXT NOT NULL CHECK (json_valid(allowlisted_usage_json)),
        api_equivalent_cost_microusd INTEGER,
        price_entry_id TEXT REFERENCES price_entry(id),
        price_status TEXT NOT NULL CHECK (price_status IN ('priced', 'unknown_model', 'unknown_price', 'partial_usage')),
        source_presence TEXT NOT NULL DEFAULT 'present' CHECK (source_presence IN ('present', 'missing')),
        inserted_at TEXT NOT NULL
      ) STRICT;

      CREATE INDEX usage_event_occurred_at_idx ON usage_event(occurred_at_utc);
      CREATE INDEX usage_event_client_time_idx ON usage_event(client, occurred_at_utc);
      CREATE INDEX usage_event_workspace_time_idx ON usage_event(workspace_id, occurred_at_utc);
      CREATE INDEX usage_event_model_time_idx ON usage_event(canonical_model_id, occurred_at_utc);
    `,
  },
  {
    version: 2,
    sql: rebuildClientTables(deepSeekClients),
  },
  {
    version: 3,
    sql: rebuildClientTables([...deepSeekClients, 'antigravity']),
  },
  {
    version: 4,
    // Existing sessions may never be scanned again. Leave identities and cursors intact.
    sql: `
      UPDATE project SET name = CASE WHEN EXISTS (
        SELECT 1 FROM workspace
        WHERE project_id = project.id AND private_path(display_path) = '~'
      ) THEN '~' ELSE private_project(name) END;
      UPDATE workspace SET display_path = private_path(display_path);
      UPDATE observed_model SET provider = private_model(provider), model = private_model(model);
    `,
  },
  {
    version: 5,
    sql: rebuildExtensibleClientTables(),
  },
];

function rebuildExtensibleClientTables(): string {
  return `
      DROP INDEX IF EXISTS usage_event_client_time_idx;
      DROP INDEX IF EXISTS usage_event_workspace_time_idx;
      DROP INDEX IF EXISTS usage_event_model_time_idx;
      DROP INDEX IF EXISTS usage_event_occurred_at_idx;

      ALTER TABLE usage_event RENAME TO usage_event_old;
      CREATE TABLE usage_event (
        id TEXT PRIMARY KEY,
        source_fingerprint TEXT NOT NULL UNIQUE,
        client TEXT NOT NULL CHECK (length(client) >= 1 AND length(client) <= 64),
        source_session_hash TEXT NOT NULL,
        occurred_at_utc TEXT NOT NULL,
        workspace_id TEXT REFERENCES workspace(id),
        observed_model_id TEXT REFERENCES observed_model(id),
        canonical_model_id TEXT REFERENCES canonical_model(id),
        uncached_input_tokens INTEGER CHECK (uncached_input_tokens >= 0),
        uncached_input_status TEXT NOT NULL CHECK (uncached_input_status IN ('known', 'not_applicable', 'unknown')),
        cache_read_tokens INTEGER CHECK (cache_read_tokens >= 0),
        cache_read_status TEXT NOT NULL CHECK (cache_read_status IN ('known', 'not_applicable', 'unknown')),
        cache_write_tokens INTEGER CHECK (cache_write_tokens >= 0),
        cache_write_status TEXT NOT NULL CHECK (cache_write_status IN ('known', 'not_applicable', 'unknown')),
        output_tokens INTEGER CHECK (output_tokens >= 0),
        output_status TEXT NOT NULL CHECK (output_status IN ('known', 'not_applicable', 'unknown')),
        reasoning_output_tokens INTEGER CHECK (reasoning_output_tokens >= 0),
        reasoning_output_status TEXT NOT NULL CHECK (reasoning_output_status IN ('known', 'not_applicable', 'unknown')),
        reported_total_tokens INTEGER CHECK (reported_total_tokens >= 0),
        normalized_total_tokens INTEGER CHECK (normalized_total_tokens >= 0),
        normalization_status TEXT NOT NULL CHECK (normalization_status IN ('complete', 'partial', 'discrepant', 'invalid')),
        allowlisted_usage_json TEXT NOT NULL CHECK (json_valid(allowlisted_usage_json)),
        api_equivalent_cost_microusd INTEGER,
        price_entry_id TEXT REFERENCES price_entry(id),
        price_status TEXT NOT NULL CHECK (price_status IN ('priced', 'unknown_model', 'unknown_price', 'partial_usage')),
        source_presence TEXT NOT NULL DEFAULT 'present' CHECK (source_presence IN ('present', 'missing')),
        inserted_at TEXT NOT NULL
      ) STRICT;

      INSERT INTO usage_event SELECT * FROM usage_event_old;
      DROP TABLE usage_event_old;

      CREATE INDEX usage_event_occurred_at_idx ON usage_event(occurred_at_utc);
      CREATE INDEX usage_event_client_time_idx ON usage_event(client, occurred_at_utc);
      CREATE INDEX usage_event_workspace_time_idx ON usage_event(workspace_id, occurred_at_utc);
      CREATE INDEX usage_event_model_time_idx ON usage_event(canonical_model_id, occurred_at_utc);

      ALTER TABLE collector_state RENAME TO collector_state_old;
      CREATE TABLE collector_state (
        client TEXT PRIMARY KEY CHECK (length(client) >= 1 AND length(client) <= 64),
        availability TEXT NOT NULL CHECK (availability IN ('available', 'missing', 'unsupported', 'error')),
        source_location_hash TEXT,
        last_successful_sync_at TEXT,
        message TEXT,
        updated_at TEXT NOT NULL
      ) STRICT;
      INSERT INTO collector_state SELECT * FROM collector_state_old;
      DROP TABLE collector_state_old;

      CREATE TABLE custom_source (
        id TEXT PRIMARY KEY CHECK (length(id) >= 1 AND length(id) <= 64),
        label TEXT NOT NULL,
        color TEXT NOT NULL,
        format TEXT NOT NULL CHECK (format IN ('generic-jsonl', 'codex-jsonl', 'claude-jsonl', 'pi-jsonl', 'antigravity-dir', 'dsh-zstd', 'opencode-sqlite')),
        location TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;
    `;
}

function rebuildClientTables(clients: readonly AgentClientId[]): string {
  const allowedClients = clients.map((client) => `'${client}'`).join(', ');
  // SQLite requires a table rebuild to change a CHECK constraint.
  return `
      DROP INDEX IF EXISTS usage_event_client_time_idx;
      DROP INDEX IF EXISTS usage_event_workspace_time_idx;
      DROP INDEX IF EXISTS usage_event_model_time_idx;
      DROP INDEX IF EXISTS usage_event_occurred_at_idx;

      ALTER TABLE usage_event RENAME TO usage_event_old;
      CREATE TABLE usage_event (
        id TEXT PRIMARY KEY,
        source_fingerprint TEXT NOT NULL UNIQUE,
        client TEXT NOT NULL CHECK (client IN (${allowedClients})),
        source_session_hash TEXT NOT NULL,
        occurred_at_utc TEXT NOT NULL,
        workspace_id TEXT REFERENCES workspace(id),
        observed_model_id TEXT REFERENCES observed_model(id),
        canonical_model_id TEXT REFERENCES canonical_model(id),
        uncached_input_tokens INTEGER CHECK (uncached_input_tokens >= 0),
        uncached_input_status TEXT NOT NULL CHECK (uncached_input_status IN ('known', 'not_applicable', 'unknown')),
        cache_read_tokens INTEGER CHECK (cache_read_tokens >= 0),
        cache_read_status TEXT NOT NULL CHECK (cache_read_status IN ('known', 'not_applicable', 'unknown')),
        cache_write_tokens INTEGER CHECK (cache_write_tokens >= 0),
        cache_write_status TEXT NOT NULL CHECK (cache_write_status IN ('known', 'not_applicable', 'unknown')),
        output_tokens INTEGER CHECK (output_tokens >= 0),
        output_status TEXT NOT NULL CHECK (output_status IN ('known', 'not_applicable', 'unknown')),
        reasoning_output_tokens INTEGER CHECK (reasoning_output_tokens >= 0),
        reasoning_output_status TEXT NOT NULL CHECK (reasoning_output_status IN ('known', 'not_applicable', 'unknown')),
        reported_total_tokens INTEGER CHECK (reported_total_tokens >= 0),
        normalized_total_tokens INTEGER CHECK (normalized_total_tokens >= 0),
        normalization_status TEXT NOT NULL CHECK (normalization_status IN ('complete', 'partial', 'discrepant', 'invalid')),
        allowlisted_usage_json TEXT NOT NULL CHECK (json_valid(allowlisted_usage_json)),
        api_equivalent_cost_microusd INTEGER,
        price_entry_id TEXT REFERENCES price_entry(id),
        price_status TEXT NOT NULL CHECK (price_status IN ('priced', 'unknown_model', 'unknown_price', 'partial_usage')),
        source_presence TEXT NOT NULL DEFAULT 'present' CHECK (source_presence IN ('present', 'missing')),
        inserted_at TEXT NOT NULL
      ) STRICT;

      INSERT INTO usage_event SELECT * FROM usage_event_old;
      DROP TABLE usage_event_old;

      CREATE INDEX usage_event_occurred_at_idx ON usage_event(occurred_at_utc);
      CREATE INDEX usage_event_client_time_idx ON usage_event(client, occurred_at_utc);
      CREATE INDEX usage_event_workspace_time_idx ON usage_event(workspace_id, occurred_at_utc);
      CREATE INDEX usage_event_model_time_idx ON usage_event(canonical_model_id, occurred_at_utc);

      ALTER TABLE collector_state RENAME TO collector_state_old;
      CREATE TABLE collector_state (
        client TEXT PRIMARY KEY CHECK (client IN (${allowedClients})),
        availability TEXT NOT NULL CHECK (availability IN ('available', 'missing', 'unsupported', 'error')),
        source_location_hash TEXT,
        last_successful_sync_at TEXT,
        message TEXT,
        updated_at TEXT NOT NULL
      ) STRICT;
      INSERT INTO collector_state SELECT * FROM collector_state_old;
      DROP TABLE collector_state_old;
    `;
}
