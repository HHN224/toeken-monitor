export type QuantityStatus = 'known' | 'not_applicable' | 'unknown';

export interface TokenQuantity {
  status: QuantityStatus;
  value: number | null;
}

export interface TokenObservation {
  input: TokenQuantity;
  inputIncludesCacheRead: boolean;
  cacheRead: TokenQuantity;
  cacheWrite: TokenQuantity;
  output: TokenQuantity;
  outputIncludesReasoning: boolean;
  reasoning: TokenQuantity;
  reportedTotal: number | null;
}

export type NormalizationStatus = 'complete' | 'partial' | 'discrepant' | 'invalid';

export interface NormalizedTokenUsage {
  uncachedInput: TokenQuantity;
  cacheRead: TokenQuantity;
  cacheWrite: TokenQuantity;
  output: TokenQuantity;
  reasoningOutputDetail: TokenQuantity;
  reportedTotal: number | null;
  normalizedTotal: number | null;
  status: NormalizationStatus;
}

export function knownTokens(value: number): TokenQuantity {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Token quantity must be a non-negative safe integer, received ${value}.`);
  }

  return { status: 'known', value };
}

export function unknownTokens(): TokenQuantity {
  return { status: 'unknown', value: null };
}

export function notApplicableTokens(): TokenQuantity {
  return { status: 'not_applicable', value: null };
}

export function observedTokens(value: unknown): TokenQuantity {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? knownTokens(value)
    : unknownTokens();
}

function additiveValue(quantity: TokenQuantity): number | null {
  if (quantity.status === 'not_applicable') return 0;
  return quantity.status === 'known' ? quantity.value : null;
}

function deriveUncachedInput(observation: TokenObservation): TokenQuantity {
  if (!observation.inputIncludesCacheRead) return observation.input;

  const input = additiveValue(observation.input);
  const cacheRead = additiveValue(observation.cacheRead);
  if (input === null || cacheRead === null || input < cacheRead) return unknownTokens();
  return knownTokens(input - cacheRead);
}

function deriveOutput(observation: TokenObservation): TokenQuantity {
  if (observation.outputIncludesReasoning) return observation.output;

  const output = additiveValue(observation.output);
  const reasoning = additiveValue(observation.reasoning);
  if (output === null || reasoning === null) return unknownTokens();
  return knownTokens(output + reasoning);
}

export function normalizeTokenObservation(observation: TokenObservation): NormalizedTokenUsage {
  const uncachedInput = deriveUncachedInput(observation);
  const output = deriveOutput(observation);
  const categories = [uncachedInput, observation.cacheRead, observation.cacheWrite, output];
  const values = categories.map(additiveValue);
  const normalizedTotal = values.every((value) => value !== null)
    ? values.reduce<number>((total, value) => total + (value ?? 0), 0)
    : null;

  const invalid =
    (observation.inputIncludesCacheRead &&
      observation.input.status === 'known' &&
      observation.cacheRead.status === 'known' &&
      (observation.input.value ?? 0) < (observation.cacheRead.value ?? 0)) ||
    (observation.reportedTotal !== null &&
      (!Number.isSafeInteger(observation.reportedTotal) || observation.reportedTotal < 0));

  let status: NormalizationStatus;
  if (invalid) status = 'invalid';
  else if (normalizedTotal === null) status = 'partial';
  else if (observation.reportedTotal !== null && observation.reportedTotal !== normalizedTotal) {
    status = 'discrepant';
  } else status = 'complete';

  return {
    uncachedInput,
    cacheRead: observation.cacheRead,
    cacheWrite: observation.cacheWrite,
    output,
    reasoningOutputDetail: observation.reasoning,
    reportedTotal: observation.reportedTotal,
    normalizedTotal,
    status,
  };
}
