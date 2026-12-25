import { describe, expect, it } from 'vitest';

import { parseGenericJsonlSession } from './generic-jsonl';

describe('parseGenericJsonlSession', () => {
  it('isolates metadata and repeated event IDs across interleaved sessions in one log', () => {
    const usage = { input_tokens: 10, output_tokens: 5 };
    const timestamp = '2026-12-25T08:00:00.000Z';
    const jsonl = [
      { session_id: 'a', cwd: '/work/a', model: 'one', provider: 'local' },
      { session_id: 'b', id: '1', timestamp, usage },
      { session_id: 'a', id: '1', timestamp, usage },
    ]
      .map((row) => JSON.stringify(row))
      .join('\n');

    const { samples } = parseGenericJsonlSession('custom-agent', jsonl, 'shared.jsonl');
    expect(samples).toMatchObject([
      { sourceSessionId: 'b', workspacePath: null, observedModel: null, observedProvider: null },
      {
        sourceSessionId: 'a',
        workspacePath: '/work/a',
        observedModel: 'one',
        observedProvider: 'local',
      },
    ]);
    expect(samples[0]?.sourceRecordId).not.toBe(samples[1]?.sourceRecordId);
  });

  it('extracts allowlisted token usage from OpenAI-style and Anthropic-style JSONL without keeping prompts', () => {
    const jsonl = [
      JSON.stringify({
        session_id: 'sess-1',
        cwd: 'C:\\Users\\alice\\my-app',
        timestamp: '2026-12-25T08:00:00.000Z',
        model: 'gpt-5.6-codex',
        provider: 'openai',
        prompt: 'SECRET USER PROMPT SHOULD NEVER APPEAR',
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 250,
          prompt_tokens_details: { cached_tokens: 600 },
          total_tokens: 1250,
        },
      }),
      JSON.stringify({
        id: 'msg-2',
        timestamp: '2026-12-25T08:02:00.000Z',
        message: {
          model: 'claude-sonnet-4-5',
          content: 'SECRET CODE REPLY',
          usage: {
            input_tokens: 300,
            cache_read_input_tokens: 1200,
            cache_creation_input_tokens: 100,
            output_tokens: 400,
          },
        },
      }),
    ].join('\n');

    const result = parseGenericJsonlSession('custom-cursor', jsonl, 'cursor.jsonl');
    expect(result.issues).toHaveLength(0);
    expect(result.samples).toHaveLength(2);

    const serialized = JSON.stringify(result.samples);
    expect(serialized).not.toContain('SECRET USER PROMPT');
    expect(serialized).not.toContain('SECRET CODE REPLY');

    expect(result.samples[0]).toMatchObject({
      client: 'custom-cursor',
      sourceSessionId: 'sess-1',
      observedModel: 'gpt-5.6-codex',
      observedProvider: 'openai',
      tokenObservation: {
        input: { status: 'known', value: 1000 },
        inputIncludesCacheRead: true,
        cacheRead: { status: 'known', value: 600 },
        output: { status: 'known', value: 250 },
      },
    });
    expect(result.samples[1]).toMatchObject({
      client: 'custom-cursor',
      observedModel: 'claude-sonnet-4-5',
      tokenObservation: {
        input: { status: 'known', value: 300 },
        inputIncludesCacheRead: false,
        cacheRead: { status: 'known', value: 1200 },
        cacheWrite: { status: 'known', value: 100 },
        output: { status: 'known', value: 400 },
      },
    });
  });
});
