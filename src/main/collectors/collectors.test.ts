import { describe, expect, it } from 'vitest';

import { parseClaudeSession } from './claude';
import { parseCodexSession } from './codex';
import { parseOpenCodeMessageRow } from './opencode';
import { parsePiSession } from './pi';

describe('client collectors', () => {
  it('parses Pi usage without treating reasoning as additional output', () => {
    const text = [
      JSON.stringify({
        type: 'session',
        id: 'pi-session',
        timestamp: '2026-08-01T00:00:00Z',
        cwd: 'D:/project',
      }),
      JSON.stringify({
        type: 'message',
        id: 'pi-message',
        timestamp: '2026-08-01T00:01:00Z',
        message: {
          role: 'assistant',
          provider: 'anthropic',
          model: 'claude-test',
          usage: {
            input: 10,
            output: 20,
            reasoning: 5,
            cacheRead: 30,
            cacheWrite: 40,
            totalTokens: 100,
            cost: { total: 0.01 },
          },
        },
      }),
    ].join('\n');

    const result = parsePiSession(text, 'pi.jsonl');
    expect(result.issues).toHaveLength(0);
    expect(result.samples).toHaveLength(1);
    expect(result.samples[0]?.tokenObservation.outputIncludesReasoning).toBe(true);
    expect(result.samples[0]?.workspacePath).toBe('D:/project');
  });

  it('parses Claude cache creation without adding its nested breakdown twice', () => {
    const text = JSON.stringify({
      type: 'assistant',
      uuid: 'claude-message',
      sessionId: 'claude-session',
      timestamp: '2026-08-01T00:01:00Z',
      cwd: 'D:/project',
      message: {
        role: 'assistant',
        model: 'claude-test',
        usage: {
          input_tokens: 10,
          cache_read_input_tokens: 30,
          cache_creation_input_tokens: 40,
          cache_creation: {
            ephemeral_5m_input_tokens: 15,
            ephemeral_1h_input_tokens: 25,
          },
          output_tokens: 20,
        },
      },
    });

    const result = parseClaudeSession(text, 'claude.jsonl');
    expect(result.samples[0]?.allowlistedUsage.cacheWrite).toBe(40);
    expect(result.samples[0]?.tokenObservation.reportedTotal).toBe(100);
  });

  it('uses Codex last usage and ignores cumulative usage as a second event', () => {
    const text = [
      JSON.stringify({
        type: 'session_meta',
        timestamp: '2026-08-01T00:00:00Z',
        payload: { id: 'codex-session', cwd: 'D:/project', model_provider: 'openai' },
      }),
      JSON.stringify({
        type: 'turn_context',
        timestamp: '2026-08-01T00:00:10Z',
        payload: { cwd: 'D:/project', model: 'gpt-test' },
      }),
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-08-01T00:01:00Z',
        payload: {
          type: 'token_count',
          info: {
            last_token_usage: {
              input_tokens: 120,
              cached_input_tokens: 80,
              output_tokens: 30,
              reasoning_output_tokens: 20,
              total_tokens: 150,
            },
            total_token_usage: {
              input_tokens: 1000,
              cached_input_tokens: 500,
              output_tokens: 300,
              reasoning_output_tokens: 200,
              total_tokens: 1300,
            },
          },
        },
      }),
    ].join('\n');

    const result = parseCodexSession(text, 'codex.jsonl');
    expect(result.samples).toHaveLength(1);
    expect(result.samples[0]?.allowlistedUsage.reportedTotal).toBe(150);
    expect(result.samples[0]?.observedModel).toBe('gpt-test');
  });

  it('keeps a Codex workspace when a later session header omits it', () => {
    const text = [
      JSON.stringify({
        type: 'session_meta',
        timestamp: '2026-08-01T00:00:00Z',
        payload: { id: 'codex-session', cwd: 'D:/project', model_provider: 'openai' },
      }),
      JSON.stringify({
        type: 'session_meta',
        timestamp: '2026-08-01T00:00:05Z',
        payload: { id: 'codex-session' },
      }),
      JSON.stringify({
        type: 'event_msg',
        timestamp: '2026-08-01T00:01:00Z',
        payload: {
          type: 'token_count',
          info: {
            last_token_usage: {
              input_tokens: 10,
              cached_input_tokens: 0,
              output_tokens: 2,
              total_tokens: 12,
            },
          },
        },
      }),
    ].join('\n');

    const result = parseCodexSession(text, 'codex.jsonl');
    expect(result.samples).toHaveLength(1);
    expect(result.samples[0]?.workspacePath).toBe('D:/project');
    expect(result.samples[0]?.observedProvider).toBe('openai');
  });

  it('keeps a Pi workspace when a later session header omits it', () => {
    const text = [
      JSON.stringify({
        type: 'session',
        id: 'pi-session',
        timestamp: '2026-08-01T00:00:00Z',
        cwd: 'D:/project',
      }),
      JSON.stringify({ type: 'session', id: 'pi-session', timestamp: '2026-08-01T00:00:05Z' }),
      JSON.stringify({
        type: 'message',
        id: 'pi-message',
        timestamp: '2026-08-01T00:01:00Z',
        message: {
          role: 'assistant',
          provider: 'anthropic',
          model: 'claude-test',
          usage: { input: 10, output: 20, cacheRead: 0, cacheWrite: 0, totalTokens: 30 },
        },
      }),
    ].join('\n');

    const result = parsePiSession(text, 'pi.jsonl');
    expect(result.samples[0]?.workspacePath).toBe('D:/project');
  });

  it('parses a Claude session whose first line has a UTF-8 BOM', () => {
    const text = `\uFEFF${JSON.stringify({
      type: 'assistant',
      uuid: 'claude-message',
      sessionId: 'claude-session',
      timestamp: '2026-08-01T00:01:00Z',
      cwd: 'D:/project',
      message: {
        role: 'assistant',
        model: 'claude-test',
        usage: { input_tokens: 10, output_tokens: 20 },
      },
    })}`;

    const result = parseClaudeSession(text, 'claude.jsonl');
    expect(result.issues).toHaveLength(0);
    expect(result.samples).toHaveLength(1);
  });

  it('parses OpenCode response usage with separate reasoning output', () => {
    const sample = parseOpenCodeMessageRow(
      {
        id: 'open-message',
        session_id: 'open-session',
        time_created: Date.parse('2026-08-01T00:01:00Z'),
        directory: 'D:/project',
        data: JSON.stringify({
          role: 'assistant',
          providerID: 'openai',
          modelID: 'gpt-test',
          time: { created: Date.parse('2026-08-01T00:01:00Z') },
          tokens: {
            input: 10,
            output: 20,
            reasoning: 5,
            cache: { read: 30, write: 40 },
            total: 105,
          },
          cost: 0.01,
        }),
      },
      'opencode.db',
    );

    expect(sample?.tokenObservation.outputIncludesReasoning).toBe(false);
    expect(sample?.allowlistedUsage.cacheRead).toBe(30);
    expect(sample?.observedProvider).toBe('openai');
  });
});
