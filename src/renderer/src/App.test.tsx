// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BootstrapState } from '../../shared/contracts';
import type { DashboardOverview } from '../../shared/dashboard';
import { App } from './App';

const bootstrap: BootstrapState = {
  appVersion: '0.1.0',
  platform: 'win32',
  databaseReady: true,
  collectors: [
    {
      id: 'codex',
      availability: 'available',
      lastSuccessfulSyncAt: '2026-08-04T12:00:00.000Z',
      message: null,
    },
  ],
};

const overview: DashboardOverview = {
  range: 'today',
  timeZone: 'Asia/Hong_Kong',
  generatedAt: '2026-08-04T12:00:00.000Z',
  lastSuccessfulSyncAt: '2026-08-04T12:00:00.000Z',
  totals: {
    events: 12,
    normalizedEvents: 12,
    normalizedTokens: 125_000,
    pricedEvents: 10,
    apiEquivalentCostMicrousd: 2_500_000,
  },
  tokens: { uncachedInput: 20_000, cacheRead: 75_000, cacheWrite: 5_000, output: 25_000 },
  cacheEfficiency: {
    measuredEvents: 10,
    cacheReadTokens: 75_000,
    uncachedInputTokens: 20_000,
    byClient: [
      {
        id: 'codex',
        measuredEvents: 10,
        cacheReadTokens: 75_000,
        uncachedInputTokens: 20_000,
      },
    ],
    byModel: [
      {
        id: 'gpt-5.6',
        client: 'codex',
        name: 'GPT-5.6',
        provider: 'openai',
        measuredEvents: 10,
        cacheReadTokens: 75_000,
        uncachedInputTokens: 20_000,
      },
    ],
  },
  collectors: bootstrap.collectors,
  byClient: [
    { id: 'codex', events: 12, tokens: 125_000, costMicrousd: 2_500_000, pricedEvents: 10 },
  ],
  byProject: [],
  byModel: [],
  trendGranularity: 'minute',
  trend: [
    {
      date: '2026-08-04T20:15:00',
      tokens: 125_000,
      trendTokens: 125_000,
      tokensByClient: {
        opencode: 0,
        pi: 0,
        'claude-code': 0,
        codex: 125_000,
        'deepseek-harness': 0,
        antigravity: 0,
      },
      trendTokensByClient: {
        opencode: 0,
        pi: 0,
        'claude-code': 0,
        codex: 125_000,
        'deepseek-harness': 0,
        antigravity: 0,
      },
      costMicrousd: 2_500_000,
    },
  ],
  recentSessions: [],
};

describe('App', () => {
  beforeEach(() => {
    window.usageMonitor = {
      getBootstrapState: vi.fn().mockResolvedValue(bootstrap),
      getOverview: vi.fn().mockResolvedValue(overview),
      refresh: vi.fn().mockResolvedValue(overview),
      exportCsv: vi.fn().mockResolvedValue({ canceled: false, rows: 12, fileName: 'usage.csv' }),
      deleteImportedUsage: vi.fn().mockResolvedValue({ deletedUsageEvents: 12 }),
    };
  });

  it('renders validated dashboard data from the restricted preload API', async () => {
    render(<App />);

    expect(await screen.findByText('Normalized tokens')).toBeInTheDocument();
    expect(screen.getByText('API-equivalent cost')).toBeInTheDocument();
    expect(screen.getByText("Today's token activity")).toBeInTheDocument();
    expect(screen.getAllByText('Codex')).not.toHaveLength(0);
    expect(window.usageMonitor.getOverview).toHaveBeenCalledWith('today');

    const splitToggle = screen.getByRole('button', { name: 'By client' });
    expect(splitToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(splitToggle);
    expect(splitToggle).toHaveAttribute('aria-pressed', 'true');

    expect(screen.getByText('Cache hit rate')).toBeInTheDocument();
    expect(screen.getAllByText('78.9%')).toHaveLength(2);
    const cacheTabs = screen.getByRole('group', { name: 'Cache breakdown' });
    fireEvent.click(within(cacheTabs).getByRole('button', { name: 'model' }));
    expect(screen.getByText('GPT-5.6')).toBeInTheDocument();
  });
});
