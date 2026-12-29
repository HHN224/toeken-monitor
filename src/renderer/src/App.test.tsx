// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { builtinClients, type BootstrapState, type ClientDescriptor } from '../../shared/contracts';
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

const agent: ClientDescriptor = {
  id: 'custom-orbit',
  label: 'Orbit',
  format: 'codex-jsonl',
  color: '#ffcf4a',
  builtin: false,
  displayLocation: '~/orbit/logs',
};
const withAgent: DashboardOverview = {
  ...overview,
  clients: [...builtinClients, agent],
  collectors: [
    ...overview.collectors,
    {
      id: agent.id,
      availability: 'available',
      lastSuccessfulSyncAt: overview.lastSuccessfulSyncAt,
      message: null,
    },
  ],
};

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
  beforeEach(() => {
    localStorage.clear();
    window.usageMonitor = {
      getBootstrapState: vi.fn().mockResolvedValue(bootstrap),
      setLanguage: vi.fn(),
      getOverview: vi.fn().mockResolvedValue(overview),
      refresh: vi.fn().mockResolvedValue(overview),
      exportCsv: vi.fn().mockResolvedValue({ canceled: false, rows: 12, fileName: 'usage.csv' }),
      deleteImportedUsage: vi.fn().mockResolvedValue({ deletedUsageEvents: 12 }),
      addCustomSource: vi.fn().mockResolvedValue(withAgent),
      removeCustomSource: vi.fn().mockResolvedValue(overview),
    };
  });

  it('shows custom agents in the party and Collector health and removes only after confirmation', async () => {
    vi.mocked(window.usageMonitor.getOverview).mockResolvedValue(withAgent);
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    render(<App />);

    const status = within(await screen.findByLabelText('Adventurer status'));
    expect(await status.findByText('2/7 PARTY READY')).toBeInTheDocument();
    expect(status.getByRole('img', { name: 'Orbit · available' })).toBeInTheDocument();
    const health = within(
      screen.getByRole('heading', { name: 'Collector health' }).closest('article')!,
    );
    expect(health.getByText('2/7 ready')).toBeInTheDocument();
    expect(health.getByText('Orbit')).toContainElement(health.getByText('custom'));
    expect(health.queryByRole('button', { name: 'Remove Codex' })).not.toBeInTheDocument();
    const remove = health.getByRole('button', { name: 'Remove Orbit' });
    fireEvent.click(remove);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Orbit'));
    expect(window.usageMonitor.removeCustomSource).not.toHaveBeenCalled();
    fireEvent.click(remove);
    expect(window.usageMonitor.removeCustomSource).toHaveBeenCalledWith(agent.id, 'today');
    expect(await screen.findByText('1/6 PARTY READY')).toBeInTheDocument();
    expect(remove).not.toBeInTheDocument();
  });

  it('submits the Add agent dialog and displays the synced agent', async () => {
    render(<App />);
    await screen.findByText('1/6 PARTY READY');
    fireEvent.click(screen.getByRole('button', { name: 'Add agent' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add custom agent source' }));
    const submit = dialog.getByRole('button', { name: 'Add & Sync' });
    expect(submit).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Agent display name'), { target: { value: ' Orbit ' } });
    const format = dialog.getByRole('combobox', { name: 'Log format' });
    expect(format).toHaveValue('generic-jsonl');
    fireEvent.change(format, { target: { value: agent.format } });
    fireEvent.change(dialog.getByLabelText('Local log directory or file'), {
      target: { value: ' ~/orbit/logs ' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Select color #ffcf4a' }));
    fireEvent.click(submit);

    expect(window.usageMonitor.addCustomSource).toHaveBeenCalledWith(
      {
        label: agent.label,
        format: agent.format,
        location: agent.displayLocation,
        color: agent.color,
      },
      'today',
    );
    expect(await screen.findByText('2/7 PARTY READY')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Orbit' })).toBeEnabled();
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
  it('defaults to Pixel RPG and restores the selected theme on launch', async () => {
    const { unmount } = render(<App />);
    await screen.findByText("Today's token activity");
    expect(document.documentElement.dataset.theme).toBe('pixel');
    expect(screen.getByRole('img', { name: 'Activity intensity' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'PIXEL RPG' }));
    expect(document.documentElement.dataset.theme).toBe('classic');
    expect(screen.getByText('Every agent. One honest usage picture.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /CRT/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Token loot')).not.toBeInTheDocument();
    expect(localStorage.getItem('usage-monitor:theme')).toBe('classic');
    unmount();
    render(<App />);
    await screen.findByText("Today's token activity");
    fireEvent.click(screen.getByRole('button', { name: 'CLASSIC' }));
    expect(document.documentElement.dataset.theme).toBe('pixel');
    expect(screen.getByLabelText('Token loot')).toBeInTheDocument();
  });

  it('persists CRT settings independently of the theme', async () => {
    const { unmount } = render(<App />);
    await screen.findByText('1/6 PARTY READY');
    expect(document.documentElement.dataset.crt).toBe('on');
    fireEvent.click(screen.getByRole('button', { name: 'CRT ON' }));
    expect(document.documentElement.dataset.crt).toBe('off');
    expect(localStorage.getItem('usage-monitor:crt')).toBe('off');
    unmount();
    render(<App />);
    await screen.findByText('1/6 PARTY READY');
    fireEvent.click(screen.getByRole('button', { name: 'CRT OFF' }));
    expect(document.documentElement.dataset.crt).toBe('on');
  });

  it('persists a compact HUD with stats, cache, EXP and six party indicators', async () => {
    const { unmount } = render(<App />);
    await screen.findByText("Today's token activity");
    fireEvent.click(screen.getByRole('button', { name: 'HUD' }));
    expect(localStorage.getItem('usage-monitor:hud')).toBe('hud');
    expect(screen.queryByText("Today's token activity")).not.toBeInTheDocument();
    expect(screen.queryByText('Delete imported data')).not.toBeInTheDocument();
    const summary = within(screen.getByLabelText('Usage summary'));
    expect(summary.getAllByRole('article')).toHaveLength(4);
    expect(summary.getByText('78.9%')).toBeInTheDocument();
    const status = within(screen.getByLabelText('Adventurer status'));
    expect(status.getAllByRole('img')).toHaveLength(6);
    expect(status.getByRole('img', { name: 'Codex · available' })).toBeInTheDocument();
    expect(status.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    unmount();
    render(<App />);
    await screen.findByText('1/6 PARTY READY');
    fireEvent.click(screen.getByRole('button', { name: 'FULL' }));
    expect(screen.getByText("Today's token activity")).toBeInTheDocument();
    expect(localStorage.getItem('usage-monitor:hud')).toBe('full');
  });

  it('renders proportional token loot with a four-part legend', async () => {
    render(<App />);
    const loot = await screen.findByLabelText('Token loot');
    const shares = ['60%', '16%', '4%', '20%'];
    ['Cache read', 'Uncached input', 'Cache write', 'Output'].forEach((label, i) => {
      expect(within(loot).getByText(label)).toHaveTextContent(shares[i]!);
    });
    expect(
      Array.from(
        loot.querySelectorAll<HTMLElement>('.loot-bar span'),
        (segment) => segment.style.width,
      ),
    ).toEqual(shares);
  });

  it('updates the level and party status with the selected range', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Lv.4 NOVICE SCRIBE' })).toBeInTheDocument();
    expect(screen.getByText('35,000 tokens to Lv.5')).toBeInTheDocument();
    vi.mocked(window.usageMonitor.getOverview).mockResolvedValueOnce({
      ...overview,
      range: 'all',
      collectors: [],
      totals: { ...overview.totals, normalizedTokens: 100_000_000 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'All time' }));
    expect(
      await screen.findByRole('heading', { name: 'Lv.99 OVERCLOCK TITAN' }),
    ).toBeInTheDocument();
    expect(screen.getByText('0/6 PARTY READY')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('renders the Simplified Chinese dashboard, tells the shell, and remembers the switch', async () => {
    localStorage.setItem('usage-monitor:language', 'zh');
    const { unmount } = render(<App />);

    expect(await screen.findByText('归一化 Token')).toBeInTheDocument();
    expect(screen.getByText('API 等效费用')).toBeInTheDocument();
    expect(screen.getByText('用量事件')).toBeInTheDocument();
    expect(screen.getByText('今日 Token 动态')).toBeInTheDocument();
    expect(screen.getByText('缓存命中率')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lv.4 新手抄写员' })).toBeInTheDocument();
    expect(screen.getByText('距 Lv.5 还需 35,000 Token')).toBeInTheDocument();
    expect(screen.getByText('1/6 队伍就绪')).toBeInTheDocument();
    expect(screen.getByLabelText('冒险者状态')).toBeInTheDocument();
    expect(screen.getByLabelText('Token 战利品')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(window.usageMonitor.setLanguage).toHaveBeenCalledWith('zh');

    fireEvent.click(screen.getByRole('button', { name: '像素 RPG' }));
    expect(screen.getByRole('heading', { name: '用量总览' })).toBeInTheDocument();
    expect(screen.getByText('每个 Agent，一份真实的用量全景。')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '经典' }));
    expect(screen.getByLabelText('Token 战利品')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByText('Normalized tokens')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('usage-monitor:language')).toBe('en');
    expect(window.usageMonitor.setLanguage).toHaveBeenLastCalledWith('en');

    unmount();
    render(<App />);
    expect(await screen.findByText('Normalized tokens')).toBeInTheDocument();
    expect(localStorage.getItem('usage-monitor:language')).toBe('en');
  });

  it('keeps a failed refresh visible across language switches until a successful retry', async () => {
    localStorage.setItem('usage-monitor:language', 'en');
    const week: DashboardOverview = { ...overview, range: '7d', trendGranularity: 'day' };
    vi.mocked(window.usageMonitor.refresh)
      .mockRejectedValueOnce(new Error('Refresh failed'))
      .mockResolvedValueOnce(week);

    render(<App />);
    await screen.findByText("Today's token activity");
    expect(window.usageMonitor.getOverview).toHaveBeenCalledWith('today');

    vi.mocked(window.usageMonitor.getOverview).mockResolvedValueOnce(week);
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await screen.findByText('Token trend');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Refresh failed')).toBeVisible();
    expect(window.usageMonitor.refresh).toHaveBeenCalledWith('7d');

    fireEvent.click(screen.getByRole('button', { name: '中文' }));
    expect(screen.getByText('刷新失败')).toBeVisible();
    expect(screen.queryByText('Refresh failed')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByText('Refresh failed')).toBeVisible();
    expect(screen.queryByText('刷新失败')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('button', { name: 'Refresh' })).toBeEnabled();
    expect(window.usageMonitor.refresh).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Refresh failed')).not.toBeInTheDocument();
  });

  it('opens in Chinese when the system language is Chinese and no preference is stored', async () => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('zh-CN');

    render(<App />);

    expect(await screen.findByText('归一化 Token')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EN' })).toBeInTheDocument();
    expect(localStorage.getItem('usage-monitor:language')).toBe('zh');
  });

  it('renders the custom-agent dialog in Chinese', async () => {
    localStorage.setItem('usage-monitor:language', 'zh');
    render(<App />);
    await screen.findByText('归一化 Token');

    fireEvent.click(screen.getByRole('button', { name: '添加 Agent' }));

    const dialog = within(screen.getByRole('dialog', { name: '添加自定义 Agent 数据源' }));
    expect(dialog.getByLabelText('Agent 显示名称')).toBeInTheDocument();
    expect(dialog.getByLabelText('日志格式')).toHaveDisplayValue('通用 JSONL（自动识别）');
    expect(dialog.getByLabelText('本地日志目录或文件')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: '取消' })).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: '添加并同步' })).toBeDisabled();
  });
});
