import type { CollectorIssue } from '../domain/source-usage';

export interface ParsedJsonLine {
  recordNumber: number;
  value: unknown;
}

export interface JsonLinesResult {
  records: ParsedJsonLine[];
  issues: CollectorIssue[];
}

export function parseJsonLines(text: string, sourceLocator: string): JsonLinesResult {
  const normalized = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lines = normalized.split(/\r?\n/);
  const records: ParsedJsonLine[] = [];
  const issues: CollectorIssue[] = [];

  lines.forEach((line, index) => {
    if (line.trim().length === 0) return;
    try {
      records.push({ recordNumber: index + 1, value: JSON.parse(line) as unknown });
    } catch {
      issues.push({
        code: 'invalid_json',
        sourceLocator,
        recordNumber: index + 1,
        message: 'The source record is not valid JSON; content was not retained.',
      });
    }
  });

  return { records, issues };
}
