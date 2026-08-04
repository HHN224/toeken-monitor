import type { AgentClientId } from '../../shared/contracts';
import type { TokenObservation } from './token-normalization';

export interface AllowlistedSourceUsage {
  input: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  output: number | null;
  reasoning: number | null;
  reportedTotal: number | null;
  reportedCost: number | null;
}

export interface SourceUsageSample {
  client: AgentClientId;
  sourceLocator: string;
  sourceRecordId: string;
  sourceSessionId: string;
  occurredAtUtc: string;
  workspacePath: string | null;
  observedProvider: string | null;
  observedModel: string | null;
  tokenObservation: TokenObservation;
  allowlistedUsage: AllowlistedSourceUsage;
}

export interface CollectorIssue {
  code: 'invalid_json' | 'invalid_usage' | 'read_error' | 'unsupported_format';
  sourceLocator: string;
  recordNumber: number | null;
  message: string;
}

export interface CollectorParseResult {
  samples: SourceUsageSample[];
  issues: CollectorIssue[];
}
