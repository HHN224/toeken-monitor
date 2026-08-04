import type { DatabaseSync } from 'node:sqlite';

import type { AgentClientId } from '../../shared/contracts';

export class CursorRepository {
  public constructor(private readonly database: DatabaseSync) {}

  public read<T>(client: AgentClientId, sourceLocationHash: string): T | null {
    const row = this.database
      .prepare(
        `SELECT cursor_json
           FROM ingestion_cursor
          WHERE client = ? AND source_location_hash = ?`,
      )
      .get(client, sourceLocationHash) as { cursor_json: string } | undefined;
    if (!row) return null;

    try {
      return JSON.parse(row.cursor_json) as T;
    } catch {
      return null;
    }
  }

  public write(client: AgentClientId, sourceLocationHash: string, cursor: unknown): void {
    this.database
      .prepare(
        `INSERT INTO ingestion_cursor (
           client, source_location_hash, cursor_json, updated_at
         ) VALUES (?, ?, ?, ?)
         ON CONFLICT (client, source_location_hash) DO UPDATE SET
           cursor_json = excluded.cursor_json,
           updated_at = excluded.updated_at`,
      )
      .run(client, sourceLocationHash, JSON.stringify(cursor), new Date().toISOString());
  }
}
