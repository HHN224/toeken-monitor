import { describe, expect, it } from 'vitest';

import {
  knownTokens,
  normalizeTokenObservation,
  notApplicableTokens,
  unknownTokens,
} from './token-normalization';

describe('normalizeTokenObservation', () => {
  it('subtracts OpenAI cached input and does not add reasoning twice', () => {
    const result = normalizeTokenObservation({
      input: knownTokens(120),
      inputIncludesCacheRead: true,
      cacheRead: knownTokens(80),
      cacheWrite: notApplicableTokens(),
      output: knownTokens(30),
      outputIncludesReasoning: true,
      reasoning: knownTokens(20),
      reportedTotal: 150,
    });

    expect(result.uncachedInput.value).toBe(40);
    expect(result.output.value).toBe(30);
    expect(result.normalizedTotal).toBe(150);
    expect(result.status).toBe('complete');
  });

  it('adds OpenCode reasoning to output exactly once', () => {
    const result = normalizeTokenObservation({
      input: knownTokens(20),
      inputIncludesCacheRead: false,
      cacheRead: knownTokens(50),
      cacheWrite: knownTokens(10),
      output: knownTokens(5),
      outputIncludesReasoning: false,
      reasoning: knownTokens(15),
      reportedTotal: 100,
    });

    expect(result.output.value).toBe(20);
    expect(result.normalizedTotal).toBe(100);
    expect(result.status).toBe('complete');
  });

  it('keeps missing categories unknown instead of turning them into zero', () => {
    const result = normalizeTokenObservation({
      input: knownTokens(20),
      inputIncludesCacheRead: false,
      cacheRead: unknownTokens(),
      cacheWrite: knownTokens(0),
      output: knownTokens(5),
      outputIncludesReasoning: true,
      reasoning: unknownTokens(),
      reportedTotal: null,
    });

    expect(result.normalizedTotal).toBeNull();
    expect(result.status).toBe('partial');
  });

  it('marks a reliable total mismatch as discrepant', () => {
    const result = normalizeTokenObservation({
      input: knownTokens(20),
      inputIncludesCacheRead: false,
      cacheRead: knownTokens(0),
      cacheWrite: knownTokens(0),
      output: knownTokens(5),
      outputIncludesReasoning: true,
      reasoning: unknownTokens(),
      reportedTotal: 30,
    });

    expect(result.normalizedTotal).toBe(25);
    expect(result.status).toBe('discrepant');
  });
});
