import { DatabaseSync } from 'node:sqlite';

import type { CollectorIssue, SourceUsageSample } from '../domain/source-usage';
import { parseOpenCodeMessageRow, type OpenCodeMessageRow } from './opencode';

export interface OpenCodeCursor {
  version: 1;
  lastTimeCreated: number;
  lastId: string;
}

export interface OpenCodeDelta {
  samples: SourceUsageSample[];
  issues: CollectorIssue[];
  cursor: OpenCodeCursor;
}

export function collectOpenCodeDelta(
  sourceLocator: string,
  previous: OpenCodeCursor | null,
): OpenCodeDelta {
  const database = new DatabaseSync(sourceLocator, { readOnly: true, timeout: 1000 });
  try {
    const lastTime = previous?.lastTimeCreated ?? -1;
    const lastId = previous?.lastId ?? '';
    const rows = database
      .prepare(
        `SELECT message.id,
                message.session_id,
                message.time_created,
                message.data,
                session.directory
           FROM message
           JOIN session ON session.id = message.session_id
          WHERE json_type(message.data, '$.tokens') = 'object'
            AND (message.time_created > ? OR (message.time_created = ? AND message.id > ?))
          ORDER BY message.time_created, message.id`,
      )
      .all(lastTime, lastTime, lastId) as unknown as OpenCodeMessageRow[];

    const samples: SourceUsageSample[] = [];
    const issues: CollectorIssue[] = [];
    for (const [index, row] of rows.entries()) {
      const sample = parseOpenCodeMessageRow(row, sourceLocator);
      if (sample) samples.push(sample);
      else {
        issues.push({
          code: 'invalid_usage',
          sourceLocator,
          recordNumber: index + 1,
          message: 'An OpenCode message had unsupported usage metadata.',
        });
      }
    }

    const finalRow = rows.at(-1);
    return {
      samples,
      issues,
      cursor: finalRow
        ? { version: 1, lastTimeCreated: finalRow.time_created, lastId: finalRow.id }
        : (previous ?? { version: 1, lastTimeCreated: -1, lastId: '' }),
    };
  } finally {
    database.close();
  }
}
