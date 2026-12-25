import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Box,
  BrainCircuit,
  Check,
  ChevronRight,
  Coins,
  Database,
  Download,
  FolderGit2,
  FolderOpen,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  type ActiveDotProps,
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import {
  builtinClients,
  type AgentClientId,
  type BootstrapState,
  type ClientDescriptor,
  type SourceFormat,
} from '../../shared/contracts';
import type {
  DashboardOverview,
  RangePreset,
  TrendGranularity,
  TrendPoint,
} from '../../shared/dashboard';

import { clientColors, PixelIcon } from './pixel-icons';
import { ActivityStrip, clientLabels, StatusBanner, TokenLootBar } from './rpg-panels';

const ranges: Array<{ id: RangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'all', label: 'All time' },
];

const customColorSwatches = ['#5eead4', '#ffcf4a', '#ff7b9c', '#7dd3fc', '#c084fc', '#a3e635'];

const sourceFormatOptions: Array<{
  value: SourceFormat;
  label: string;
  kind: 'directory' | 'file';
}> = [
  { value: 'generic-jsonl', label: 'Universal JSONL (Auto-detect)', kind: 'directory' },
  { value: 'codex-jsonl', label: 'Codex JSONL', kind: 'directory' },
  { value: 'claude-jsonl', label: 'Claude Code JSONL', kind: 'directory' },
  { value: 'pi-jsonl', label: 'Pi Agent JSONL', kind: 'directory' },
  { value: 'antigravity-dir', label: 'Antigravity Sessions', kind: 'directory' },
  { value: 'dsh-zstd', label: 'DeepSeek Harness (.zstd)', kind: 'directory' },
  { value: 'opencode-sqlite', label: 'OpenCode SQLite (.db)', kind: 'file' },
];

type RankingMode = 'client' | 'project' | 'model';
type CacheMode = 'client' | 'model';

function usePreference(key: string, initial: string, alternate: string) {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) === alternate ? alternate : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Keep the controls usable when storage is unavailable.
    }
  }, [key, value]);
  return [value, () => setValue((current) => (current === initial ? alternate : initial))] as const;
}

function squareDot({ cx = 0, cy = 0, fill }: ActiveDotProps) {
  return (
    <rect x={cx - 4} y={cy - 4} width={8} height={8} fill={fill} stroke="#f5f2ff" strokeWidth={2} />
  );
}

export function App(): React.JSX.Element {
  const [theme, toggleTheme] = usePreference('usage-monitor:theme', 'pixel', 'classic');
  const [crt, toggleCrt] = usePreference('usage-monitor:crt', 'on', 'off');
  const [mode, toggleMode] = usePreference('usage-monitor:hud', 'full', 'hud');
  const pixel = theme === 'pixel';
  const compact = mode === 'hud';
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.crt = pixel ? crt : 'off';
  }, [theme, pixel, crt]);

  const [bootstrap, setBootstrap] = useState<BootstrapState | null>(null);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [range, setRange] = useState<RangePreset>('today');
  const [ranking, setRanking] = useState<RankingMode>('client');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workingAction, setWorkingAction] = useState<'export' | 'delete' | 'source' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [splitTrend, setSplitTrend] = useState(false);
  const [cacheMode, setCacheMode] = useState<CacheMode>('client');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('');
  const [sourceFormat, setSourceFormat] = useState<SourceFormat>('generic-jsonl');
  const [sourceLocation, setSourceLocation] = useState('');
  const [sourceColor, setSourceColor] = useState(customColorSwatches[0]);

  useEffect(() => {
    let active = true;
    Promise.all([window.usageMonitor.getBootstrapState(), window.usageMonitor.getOverview(range)])
      .then(([nextBootstrap, nextOverview]) => {
        if (!active) return;
        setBootstrap(nextBootstrap);
        setOverview(nextOverview);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      });

    const interval = window.setInterval(() => {
      void window.usageMonitor.getOverview(range).then(
        (next) => {
          if (active) setOverview(next);
        },
        (cause: unknown) => {
          if (active) setError(errorMessage(cause));
        },
      );
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [range]);

  const clients: readonly ClientDescriptor[] = useMemo(
    () =>
      overview?.clients && overview.clients.length > 0
        ? overview.clients
        : bootstrap?.clients && bootstrap.clients.length > 0
          ? bootstrap.clients
          : builtinClients,
    [bootstrap?.clients, overview?.clients],
  );

  const clientMeta = useMemo(() => {
    const map = new Map<AgentClientId, ClientDescriptor>();
    for (const client of clients) map.set(client.id, client);
    return map;
  }, [clients]);

  const labelOf = (id: AgentClientId): string =>
    clientMeta.get(id)?.label ?? clientLabels[id] ?? id;
  const colorOf = (id: AgentClientId): string =>
    clientMeta.get(id)?.color ?? clientColors[id] ?? '#5eead4';

  const rankingRows = useMemo(() => {
    if (!overview) return [];
    if (ranking === 'client') {
      return overview.byClient.map((row) => ({
        id: row.id,
        client: row.id,
        name: clientMeta.get(row.id)?.label ?? clientLabels[row.id] ?? row.id,
        detail: `${formatInteger(row.events)} responses`,
        tokens: row.tokens,
        costMicrousd: row.costMicrousd,
      }));
    }
    return (ranking === 'project' ? overview.byProject : overview.byModel).map((row) => ({
      ...row,
      client: null,
      detail: row.detail ?? `${formatInteger(row.events)} responses`,
    }));
  }, [overview, ranking, clientMeta]);

  const cacheRows = useMemo(() => {
    if (!overview) return [];
    if (cacheMode === 'client') {
      return overview.cacheEfficiency.byClient.map((row) => ({
        key: row.id,
        name: clientMeta.get(row.id)?.label ?? clientLabels[row.id] ?? row.id,
        detail: `${formatInteger(row.measuredEvents)} measured responses`,
        cacheReadTokens: row.cacheReadTokens,
        uncachedInputTokens: row.uncachedInputTokens,
      }));
    }
    return overview.cacheEfficiency.byModel.map((row) => ({
      key: `${row.client}:${row.id}`,
      name: row.name,
      detail: [
        clientMeta.get(row.client)?.label ?? clientLabels[row.client] ?? row.client,
        row.provider,
      ]
        .filter(Boolean)
        .join(' · '),
      cacheReadTokens: row.cacheReadTokens,
      uncachedInputTokens: row.uncachedInputTokens,
    }));
  }, [cacheMode, overview, clientMeta]);

  async function refresh(): Promise<void> {
    setRefreshing(true);
    setError(null);
    try {
      const next = await window.usageMonitor.refresh(range);
      setOverview(next);
      setBootstrap(await window.usageMonitor.getBootstrapState());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setRefreshing(false);
    }
  }
  async function exportCsv(): Promise<void> {
    setWorkingAction('export');
    setError(null);
    setMessage(null);
    try {
      const result = await window.usageMonitor.exportCsv(range);
      if (!result.canceled) {
        setMessage(`Exported ${formatInteger(result.rows)} events to ${result.fileName ?? 'CSV'}.`);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWorkingAction(null);
    }
  }

  async function deleteImportedUsage(): Promise<void> {
    if (
      !window.confirm(
        'Delete all imported usage metadata? Existing source history will not be re-imported unless the local database is rebuilt.',
      )
    )
      return;
    setWorkingAction('delete');
    setError(null);
    setMessage(null);
    try {
      const result = await window.usageMonitor.deleteImportedUsage();
      setOverview(await window.usageMonitor.getOverview(range));
      setMessage(`Deleted ${formatInteger(result.deletedUsageEvents)} imported usage events.`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWorkingAction(null);
    }
  }

  async function pickSourcePath(kind: 'directory' | 'file'): Promise<void> {
    if (!window.usageMonitor.pickSourcePath) return;
    try {
      const picked = await window.usageMonitor.pickSourcePath(kind);
      if (!picked.canceled && picked.path) setSourceLocation(picked.path);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function submitCustomSource(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!window.usageMonitor.addCustomSource) return;
    const trimmedLabel = sourceLabel.trim();
    const trimmedLocation = sourceLocation.trim();
    if (!trimmedLabel || !trimmedLocation) return;
    setWorkingAction('source');
    setError(null);
    setMessage(null);
    try {
      const next = await window.usageMonitor.addCustomSource(
        {
          label: trimmedLabel,
          format: sourceFormat,
          location: trimmedLocation,
          color: sourceColor ?? '#5eead4',
        },
        range,
      );
      setOverview(next);
      setBootstrap(await window.usageMonitor.getBootstrapState());
      setAddModalOpen(false);
      setSourceLabel('');
      setSourceLocation('');
      setMessage(`Added agent source "${trimmedLabel}".`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWorkingAction(null);
    }
  }

  async function removeCustomSource(id: AgentClientId, label: string): Promise<void> {
    if (!window.usageMonitor.removeCustomSource) return;
    if (
      !window.confirm(
        `Remove custom agent source "${label}"? Historical usage events remain local.`,
      )
    ) {
      return;
    }
    setWorkingAction('source');
    setError(null);
    setMessage(null);
    try {
      const next = await window.usageMonitor.removeCustomSource(id, range);
      setOverview(next);
      setBootstrap(await window.usageMonitor.getBootstrapState());
      setMessage(`Removed agent source "${label}".`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWorkingAction(null);
    }
  }

  const normalizationCoverage = overview
    ? ratio(overview.totals.normalizedEvents, overview.totals.events)
    : 0;
  const pricingCoverage = overview
    ? ratio(overview.totals.pricedEvents, overview.totals.events)
    : 0;
  const minuteTrend = overview?.trendGranularity === 'minute';
  const activeTrendBuckets = overview?.trend.filter((point) => point.tokens > 0).length ?? 0;
  const visibleTrendClients = useMemo(() => {
    if (!overview) return [] as AgentClientId[];
    const activeIds = new Set(
      overview.byClient.filter((row) => row.tokens > 0).map((row) => row.id),
    );
    const ordered = clients.map((client) => client.id).filter((id) => activeIds.has(id));
    for (const id of activeIds) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    return ordered;
  }, [clients, overview]);
  const overallCacheRate = overview
    ? cacheHitRatio(
        overview.cacheEfficiency.cacheReadTokens,
        overview.cacheEfficiency.uncachedInputTokens,
      )
    : null;

  const collectors = overview?.collectors ?? bootstrap?.collectors ?? [];
  const maxTokens = Math.max(0, ...rankingRows.slice(0, 8).map((row) => row.tokens));
  const tick = { fill: pixel ? '#a49bc9' : '#75859b', fontSize: pixel ? 12 : 11 };
  const activeDot = pixel ? squareDot : { r: 3, strokeWidth: 0 };

  return (
    <main className={compact ? 'app-shell compact' : 'app-shell'}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            {pixel ? <PixelIcon name="mana" size={32} /> : <Sparkles size={18} strokeWidth={1.8} />}
          </div>
          <div>
            {pixel ? (
              <>
                <h1>Personal Usage Monitor</h1>
                {!compact && (
                  <p className="period">
                    {overview?.timeZone ?? 'Local time'} · v{bootstrap?.appVersion ?? '…'}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="eyebrow">Personal Usage Monitor</p>
                <h1>Usage overview</h1>
              </>
            )}
          </div>
        </div>

        <div className="toolbar">
          <div className="range-tabs" aria-label="Date range">
            {ranges.map((item) => (
              <button
                aria-pressed={range === item.id}
                className={range === item.id ? 'range-tab active' : 'range-tab'}
                key={item.id}
                onClick={() => setRange(item.id)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          {!compact && (
            <button
              className="action-button"
              disabled={workingAction !== null}
              onClick={() => void exportCsv()}
              type="button"
            >
              {pixel ? <PixelIcon name="chest" /> : <Download size={15} />}
              {workingAction === 'export' ? 'Exporting' : 'Export CSV'}
            </button>
          )}
          <button
            className="refresh-button"
            disabled={refreshing}
            onClick={() => void refresh()}
            type="button"
          >
            {pixel ? (
              <PixelIcon name="refresh" className={refreshing ? 'spin' : ''} />
            ) : (
              <RefreshCw className={refreshing ? 'spin' : ''} size={15} />
            )}
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
          <div className="display-controls">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={pixel}
              title={pixel ? 'Switch to Classic' : 'Switch to Pixel RPG'}
            >
              {pixel ? 'PIXEL RPG' : 'CLASSIC'}
            </button>
            {pixel && (
              <button type="button" aria-pressed={crt === 'on'} onClick={toggleCrt}>
                CRT {crt.toUpperCase()}
              </button>
            )}
            <button type="button" aria-pressed={compact} onClick={toggleMode}>
              {compact ? 'FULL' : 'HUD'}
            </button>
          </div>
        </div>
      </header>

      {pixel || compact ? (
        <StatusBanner
          tokens={overview?.totals.normalizedTokens ?? 0}
          collectors={collectors}
          clients={clients}
          compact={compact}
        />
      ) : (
        <section className="hero-copy">
          <div>
            <span className="period-pill">
              {ranges.find((item) => item.id === range)?.label} ·{' '}
              {overview?.timeZone ?? 'Local time'}
            </span>
            <h2>Every agent. One honest usage picture.</h2>
            <p>
              Local response metadata only—normalized across clients without copying prompts,
              replies, code, or tool output.
            </p>
          </div>
          <div className="version-chip">v{bootstrap?.appVersion ?? '0.1.0'}</div>
        </section>
      )}

      {error ? (
        <section className="notice notice-error">
          <AlertCircle size={18} />
          <div>
            <strong>Refresh failed</strong>
            <span>{error}</span>
          </div>
        </section>
      ) : null}

      {message ? (
        <section className="notice notice-success">
          <Check size={18} />
          <div>
            <strong>Done</strong>
            <span>{message}</span>
          </div>
        </section>
      ) : null}
      <section className="metric-grid" aria-label="Usage summary">
        <MetricCard
          detail={`${formatPercent(normalizationCoverage)} normalized coverage`}
          icon={pixel ? <PixelIcon name="mana" size={48} /> : <Activity size={18} />}
          label="Normalized tokens"
          value={overview ? formatTokens(overview.totals.normalizedTokens) : '—'}
        />
        <MetricCard
          detail={`${formatPercent(pricingCoverage)} exact price coverage`}
          icon={pixel ? <PixelIcon name="coin" size={48} /> : <Coins size={18} />}
          label="API-equivalent cost"
          value={
            overview && overview.totals.pricedEvents > 0
              ? formatCost(overview.totals.apiEquivalentCostMicrousd)
              : 'Unknown'
          }
        />
        <MetricCard
          detail="Model responses, not user turns"
          icon={pixel ? <PixelIcon name="scroll" size={48} /> : <Database size={18} />}
          label="Usage events"
          value={overview ? formatInteger(overview.totals.events) : '—'}
        />
        {compact && (
          <article className="metric-card hud-cache">
            <div className="metric-icon">
              {pixel ? <PixelIcon name="shield" size={32} /> : <Database size={18} />}
            </div>
            <div>
              <p>Cache hit rate</p>
              <strong>{overallCacheRate === null ? '—' : formatCacheRate(overallCacheRate)}</strong>
              <div className="cache-progress">
                <span style={{ width: `${(overallCacheRate ?? 0) * 100}%` }} />
              </div>
            </div>
          </article>
        )}
      </section>
      {!compact && (
        <>
          {pixel && overview && <TokenLootBar tokens={overview.tokens} />}
          <section className="dashboard-grid">
            <article className="panel trend-panel">
              <PanelHeading
                eyebrow="Observed usage"
                title={minuteTrend ? "Today's token activity" : 'Token trend'}
              >
                <div className="trend-heading-actions">
                  <span className="status-chip">
                    {minuteTrend
                      ? `Smoothed trend · ${activeTrendBuckets} active minutes`
                      : `${activeTrendBuckets} active days`}
                  </span>
                  <button
                    aria-pressed={splitTrend}
                    className={splitTrend ? 'trend-toggle active' : 'trend-toggle'}
                    onClick={() => setSplitTrend((current) => !current)}
                    type="button"
                  >
                    <span aria-hidden="true" className="toggle-track">
                      <span />
                    </span>
                    By client
                  </button>
                </div>
              </PanelHeading>
              {splitTrend && visibleTrendClients.length > 0 ? (
                <div className="trend-legend">
                  {visibleTrendClients.map((client) => (
                    <span key={client}>
                      <i style={{ backgroundColor: colorOf(client) }} />
                      {labelOf(client)}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="chart-wrap">
                {overview && overview.trend.length > 0 ? (
                  <ResponsiveContainer height="100%" width="100%">
                    <AreaChart
                      data={overview.trend}
                      margin={{ left: 0, right: 8, top: 16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="token-fill" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor="#819dff" stopOpacity={0.32} />
                          <stop offset="100%" stopColor="#819dff" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke={pixel ? '#453d66' : '#263244'}
                        strokeWidth={pixel ? 2 : 1}
                        strokeDasharray={pixel ? '5 5' : '3 6'}
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="date"
                        minTickGap={36}
                        tick={tick}
                        tickFormatter={(value: string) =>
                          formatTrendLabel(value, overview.trendGranularity)
                        }
                        tickLine={false}
                      />
                      <YAxis
                        axisLine={false}
                        tick={tick}
                        tickFormatter={formatCompact}
                        tickLine={false}
                        width={48}
                      />
                      <Tooltip
                        content={
                          <ChartTooltip
                            granularity={overview.trendGranularity}
                            splitByClient={splitTrend}
                          />
                        }
                        isAnimationActive={pixel ? false : 'auto'}
                        cursor={{ stroke: pixel ? '#e6e2f8' : '#566dba' }}
                      />
                      {splitTrend ? (
                        visibleTrendClients.map((client) => (
                          <Area
                            activeDot={activeDot}
                            dataKey={`${minuteTrend ? 'trendTokensByClient' : 'tokensByClient'}.${client}`}
                            dot={false}
                            fill="transparent"
                            isAnimationActive={false}
                            key={client}
                            name={labelOf(client)}
                            stroke={colorOf(client)}
                            strokeWidth={2}
                            type={pixel ? 'stepAfter' : 'monotone'}
                          />
                        ))
                      ) : (
                        <Area
                          activeDot={activeDot}
                          dataKey={minuteTrend ? 'trendTokens' : 'tokens'}
                          dot={false}
                          fill={pixel ? '#243455' : 'url(#token-fill)'}
                          isAnimationActive={false}
                          name="Total"
                          stroke={pixel ? '#4dc4ff' : '#8ba5ff'}
                          strokeWidth={pixel ? 3 : 2}
                          type={pixel ? 'stepAfter' : 'monotone'}
                        />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState icon={<Activity size={22} />} text="No usage in this range yet." />
                )}
              </div>
              {pixel && overview && overview.trend.length > 0 && (
                <ActivityStrip trend={overview.trend} />
              )}
            </article>

            <article className="panel cache-panel">
              <PanelHeading
                eyebrow="Efficiency"
                title="Cache hit rate"
                icon={pixel && <PixelIcon name="shield" size={32} />}
              >
                <div aria-label="Cache breakdown" className="mini-tabs" role="group">
                  {(['client', 'model'] as const).map((mode) => (
                    <button
                      className={cacheMode === mode ? 'mini-tab active' : 'mini-tab'}
                      key={mode}
                      onClick={() => setCacheMode(mode)}
                      type="button"
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </PanelHeading>
              {overview && overallCacheRate !== null ? (
                <>
                  <div className="cache-summary">
                    <div>
                      <strong>{formatCacheRate(overallCacheRate)}</strong>
                      <span>of measured input reused</span>
                    </div>
                    <div className="cache-summary-copy">
                      <strong>
                        {formatTokens(overview.cacheEfficiency.cacheReadTokens)} cached ·{' '}
                        {formatTokens(overview.cacheEfficiency.uncachedInputTokens)} fresh
                      </strong>
                      <span>
                        Measured on {formatInteger(overview.cacheEfficiency.measuredEvents)} of{' '}
                        {formatInteger(overview.totals.events)} responses
                      </span>
                    </div>
                  </div>
                  <div className="cache-progress" aria-hidden="true">
                    <span style={{ width: `${overallCacheRate * 100}%` }} />
                  </div>
                  <div className="cache-list">
                    {cacheRows.slice(0, 6).map((row) => {
                      const rate = cacheHitRatio(row.cacheReadTokens, row.uncachedInputTokens) ?? 0;
                      return (
                        <div className="cache-row" key={row.key}>
                          <div className="cache-row-copy">
                            <strong>{row.name}</strong>
                            <span>{row.detail}</span>
                          </div>
                          <div className="cache-row-meter" aria-hidden="true">
                            <span style={{ width: `${rate * 100}%` }} />
                          </div>
                          <div className="cache-row-value">
                            <strong>{formatCacheRate(rate)}</strong>
                            <span>{formatTokens(row.cacheReadTokens)} cached</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={<Database size={22} />}
                  text="No comparable cache data in this range."
                />
              )}
            </article>

            <article className="panel ranking-panel">
              <div className="panel-heading ranking-heading">
                <div>
                  <p className="eyebrow">Attribution</p>
                  <h3>Where usage came from</h3>
                </div>
                <div className="mini-tabs">
                  {(['client', 'project', 'model'] as const).map((mode) => (
                    <button
                      className={ranking === mode ? 'mini-tab active' : 'mini-tab'}
                      key={mode}
                      onClick={() => setRanking(mode)}
                      type="button"
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ranking-list">
                {rankingRows.length > 0 ? (
                  rankingRows.slice(0, 8).map((row, index) => (
                    <div className="ranking-row" key={row.id}>
                      <span className="rank-number">{String(index + 1).padStart(2, '0')}</span>
                      <div className="ranking-copy">
                        <strong>{row.name}</strong>
                        <span>{row.detail}</span>
                      </div>
                      {pixel && (
                        <div className="ranking-meter" aria-hidden="true">
                          <span
                            style={{
                              width: `${ratio(row.tokens, maxTokens) * 100}%`,
                              backgroundColor: row.client ? colorOf(row.client) : undefined,
                            }}
                          />
                        </div>
                      )}
                      <div className="ranking-value">
                        <strong>{formatTokens(row.tokens)}</strong>
                        {row.costMicrousd > 0 ? <span>{formatCost(row.costMicrousd)}</span> : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    icon={<FolderGit2 size={22} />}
                    text="No attribution data in this range."
                  />
                )}
              </div>
            </article>

            <article className="panel collector-panel">
              <PanelHeading eyebrow="Extensible sources" title="Collector health">
                <div className="collector-heading-actions">
                  <span className="status-chip">
                    {collectors.filter((item) => item.availability === 'available').length}/
                    {clients.length} ready
                  </span>
                  {window.usageMonitor.addCustomSource && (
                    <button
                      className="add-source-button"
                      disabled={workingAction !== null}
                      onClick={() => setAddModalOpen(true)}
                      type="button"
                    >
                      <Plus size={13} />
                      Add agent
                    </button>
                  )}
                </div>
              </PanelHeading>
              <div className="collector-list">
                {collectors.map((collector) => {
                  const meta = clientMeta.get(collector.id);
                  const displayName = labelOf(collector.id);
                  const isCustom = meta ? !meta.builtin : false;
                  return (
                    <div className="collector-row" key={collector.id}>
                      <div className="client-icon">
                        {pixel ? (
                          <PixelIcon
                            name={collector.id}
                            size={32}
                            accentColor={colorOf(collector.id)}
                          />
                        ) : (
                          displayName.slice(0, 1)
                        )}
                      </div>
                      <div className="collector-copy">
                        <strong>
                          {displayName}
                          {isCustom ? <em className="custom-tag">custom</em> : null}
                        </strong>
                        <span>
                          {collector.message ?? syncLabel(collector.lastSuccessfulSyncAt)}
                        </span>
                      </div>
                      <span className={`collector-state state-${collector.availability}`}>
                        {collector.availability === 'available' ? (
                          <Check size={12} />
                        ) : (
                          <AlertCircle size={12} />
                        )}
                        {collector.availability}
                      </span>
                      {isCustom && window.usageMonitor.removeCustomSource ? (
                        <button
                          aria-label={`Remove ${displayName}`}
                          className="remove-source-button"
                          disabled={workingAction !== null}
                          onClick={() => void removeCustomSource(collector.id, displayName)}
                          title={`Remove ${displayName}`}
                          type="button"
                        >
                          <X size={13} />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </article>

            <article className="panel sessions-panel">
              <PanelHeading eyebrow="Drill-down" title="Recent sessions" />
              <div className="session-list">
                {(overview?.recentSessions ?? []).slice(0, 7).map((session) => (
                  <div className="session-row" key={`${session.client}:${session.id}`}>
                    <div className="session-icon">
                      {pixel ? (
                        <PixelIcon
                          name={session.client}
                          size={32}
                          accentColor={colorOf(session.client)}
                        />
                      ) : session.project ? (
                        <FolderGit2 size={15} />
                      ) : (
                        <BrainCircuit size={15} />
                      )}
                    </div>
                    <div className="session-copy">
                      <strong>{session.project ?? labelOf(session.client)}</strong>
                      <span>
                        {session.model ?? 'Unknown model'} · {formatInteger(session.events)}{' '}
                        responses
                      </span>
                    </div>
                    <div className="session-value">
                      <strong>{formatTokens(session.tokens)}</strong>
                      <span>{formatDateTime(session.lastEventAt)}</span>
                    </div>
                    <ChevronRight size={14} />
                  </div>
                ))}
                {overview && overview.recentSessions.length === 0 ? (
                  <EmptyState icon={<Box size={22} />} text="No recent sessions in this range." />
                ) : null}
              </div>
            </article>
          </section>

          {addModalOpen ? (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-agent-title"
            >
              <form className="source-modal" onSubmit={(event) => void submitCustomSource(event)}>
                <div className="source-modal-head">
                  <div>
                    <p className="eyebrow">Extensible agent registry</p>
                    <h3 id="add-agent-title">Add custom agent source</h3>
                  </div>
                  <button
                    aria-label="Close dialog"
                    className="modal-close"
                    onClick={() => setAddModalOpen(false)}
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>

                <label className="source-field">
                  <span>Agent display name</span>
                  <input
                    maxLength={48}
                    onChange={(event) => setSourceLabel(event.target.value)}
                    placeholder="e.g. Cursor, Aider, Cline, My Agent"
                    required
                    type="text"
                    value={sourceLabel}
                  />
                </label>

                <label className="source-field">
                  <span>Log format</span>
                  <select
                    onChange={(event) => setSourceFormat(event.target.value as SourceFormat)}
                    value={sourceFormat}
                  >
                    {sourceFormatOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="source-field">
                  <span>Local log directory or file</span>
                  <div className="source-path-row">
                    <input
                      maxLength={512}
                      onChange={(event) => setSourceLocation(event.target.value)}
                      placeholder="~/.my-agent/sessions or C:\path\to\logs"
                      required
                      type="text"
                      value={sourceLocation}
                    />
                    {window.usageMonitor.pickSourcePath ? (
                      <button
                        className="browse-button"
                        onClick={() =>
                          void pickSourcePath(
                            sourceFormatOptions.find((o) => o.value === sourceFormat)?.kind ??
                              'directory',
                          )
                        }
                        type="button"
                      >
                        <FolderOpen size={14} />
                        Browse
                      </button>
                    ) : null}
                  </div>
                </label>

                <div className="source-field">
                  <span>Accent color</span>
                  <div className="swatch-row">
                    {customColorSwatches.map((hex) => (
                      <button
                        aria-label={`Select color ${hex}`}
                        aria-pressed={sourceColor === hex}
                        className={sourceColor === hex ? 'swatch active' : 'swatch'}
                        key={hex}
                        onClick={() => setSourceColor(hex)}
                        style={{ backgroundColor: hex }}
                        type="button"
                      />
                    ))}
                  </div>
                </div>

                <p className="source-privacy-note">
                  Read-only local scan. Only allowlisted token metadata is imported — prompts and
                  code are never stored.
                </p>

                <div className="source-modal-actions">
                  <button
                    className="action-button"
                    onClick={() => setAddModalOpen(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="refresh-button"
                    disabled={
                      workingAction !== null || !sourceLabel.trim() || !sourceLocation.trim()
                    }
                    type="submit"
                  >
                    {workingAction === 'source' ? 'Syncing…' : 'Add & Sync'}
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <footer>
            <div className="footer-status">
              <span className={overview ? 'health-dot health-ready' : 'health-dot'} />
              {overview
                ? `Last synchronized ${syncLabel(overview.lastSuccessfulSyncAt)}`
                : 'Loading local usage metadata…'}
            </div>
            <div className="footer-actions">
              <span>Imported history stays local.</span>
              <button
                className="danger-button"
                disabled={workingAction !== null}
                onClick={() => void deleteImportedUsage()}
                type="button"
              >
                {pixel ? <PixelIcon name="skull" /> : <Trash2 size={13} />}
                {workingAction === 'delete' ? 'Deleting' : 'Delete imported data'}
              </button>
            </div>
          </footer>
        </>
      )}
    </main>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}

function MetricCard({ icon, label, value, detail }: MetricCardProps): React.JSX.Element {
  return (
    <article className="metric-card">
      <div className="metric-icon">{icon}</div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <span>{detail}</span>
      </div>
    </article>
  );
}

function PanelHeading({
  eyebrow,
  icon,
  title,
  children,
}: {
  eyebrow: string;
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="panel-heading">
      {icon}
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h3>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="empty-state">
      {icon}
      <span>{text}</span>
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  granularity,
  splitByClient,
}: Record<string, unknown> & { granularity: TrendGranularity; splitByClient: boolean }) {
  const points = payload as
    | Array<{
        value: number;
        name: string;
        color: string;
        dataKey: string;
        payload: TrendPoint;
      }>
    | undefined;
  if (!active || !points?.[0]) return null;

  if (splitByClient) {
    return (
      <div className="chart-tooltip">
        <span>{formatTrendLabel(String(label), granularity, true)}</span>
        <div className="chart-tooltip-series">
          {points
            .filter((point) => point.value > 0)
            .map((point) => {
              const client = point.dataKey.split('.').at(-1) as AgentClientId;
              return (
                <div className="chart-tooltip-row" key={client}>
                  <i style={{ backgroundColor: point.color }} />
                  <span>{point.name}</span>
                  <strong>{formatTokens(point.value)}</strong>
                  {granularity === 'minute' ? (
                    <small>Actual: {formatTokens(point.payload.tokensByClient[client] ?? 0)}</small>
                  ) : null}
                </div>
              );
            })}
        </div>
      </div>
    );
  }

  const point = points[0];
  return (
    <div className="chart-tooltip">
      <span>{formatTrendLabel(String(label), granularity, true)}</span>
      <strong>{formatTokens(point.value)}</strong>
      {granularity === 'minute' ? (
        <small>Actual minute: {formatTokens(point.payload.tokens)}</small>
      ) : null}
    </div>
  );
}

function ratio(value: number, total: number): number {
  return total === 0 ? 0 : value / total;
}

function cacheHitRatio(cacheReadTokens: number, uncachedInputTokens: number): number | null {
  const measuredInput = cacheReadTokens + uncachedInputTokens;
  return measuredInput === 0 ? null : cacheReadTokens / measuredInput;
}

function formatCacheRate(value: number): string {
  return new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(
    value,
  );
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 }).format(
    value,
  );
}

function formatInteger(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  );
}

function formatTokens(value: number): string {
  return value < 10_000 ? formatInteger(value) : formatCompact(value);
}

function formatTrendLabel(value: string, granularity: TrendGranularity, detailed = false): string {
  const date = new Date(granularity === 'minute' ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  const options: Intl.DateTimeFormatOptions =
    granularity === 'minute'
      ? detailed
        ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric' };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function formatCost(microusd: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: microusd < 10_000 ? 4 : 2,
  }).format(microusd / 1_000_000);
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function syncLabel(value: string | null): string {
  if (!value) return 'not synchronized yet';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return 'not synchronized yet';
  const seconds = Math.max(0, Math.round((Date.now() - parsed) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86_400)}d ago`;
}

function errorMessage(_cause: unknown): string {
  return 'Local operation failed. Check file access and try again.';
}
