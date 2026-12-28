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
  type Language,
  type SourceFormat,
} from '../../shared/contracts';
import type {
  DashboardOverview,
  RangePreset,
  TrendGranularity,
  TrendPoint,
} from '../../shared/dashboard';

import { clientColors, PixelIcon } from './pixel-icons';
import { copy, languageStorageKey, localeOf, localizeCollectorMessage } from './i18n';
import { ActivityStrip, clientLabels, StatusBanner, TokenLootBar } from './rpg-panels';

const ranges: Array<{ id: RangePreset }> = [
  { id: 'today' },
  { id: '7d' },
  { id: '30d' },
  { id: 'all' },
];

const customColorSwatches = ['#5eead4', '#ffcf4a', '#ff7b9c', '#7dd3fc', '#c084fc', '#a3e635'];

const sourceFormatOptions: Array<{
  value: SourceFormat;
  kind: 'directory' | 'file';
}> = [
  { value: 'generic-jsonl', kind: 'directory' },
  { value: 'codex-jsonl', kind: 'directory' },
  { value: 'claude-jsonl', kind: 'directory' },
  { value: 'pi-jsonl', kind: 'directory' },
  { value: 'antigravity-dir', kind: 'directory' },
  { value: 'dsh-zstd', kind: 'directory' },
  { value: 'opencode-sqlite', kind: 'file' },
];

type RankingMode = 'client' | 'project' | 'model';
type CacheMode = 'client' | 'model';

function usePreference<T extends string>(key: string, initial: T, alternate: T) {
  const [value, setValue] = useState<T>(() => {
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

function preferredLanguage(): Language {
  try {
    const stored = localStorage.getItem(languageStorageKey);
    if (stored === 'en' || stored === 'zh') return stored;
  } catch {
    // Fall back to the system language when storage is unavailable.
  }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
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
  const [initialLanguage] = useState<Language>(preferredLanguage);
  const [language, toggleLanguagePreference] = usePreference(
    languageStorageKey,
    initialLanguage,
    initialLanguage === 'zh' ? 'en' : 'zh',
  );
  const c = copy[language];
  const pixel = theme === 'pixel';
  const compact = mode === 'hud';
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.crt = pixel ? crt : 'off';
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  }, [theme, pixel, crt, language]);

  useEffect(() => {
    window.usageMonitor.setLanguage?.(language);
  }, [language]);

  const [bootstrap, setBootstrap] = useState<BootstrapState | null>(null);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [range, setRange] = useState<RangePreset>('today');
  const [ranking, setRanking] = useState<RankingMode>('client');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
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
      .catch(() => {
        if (active) setError(true);
      });

    const interval = window.setInterval(() => {
      void window.usageMonitor.getOverview(range).then(
        (next) => {
          if (active) setOverview(next);
        },
        () => {
          if (active) setError(true);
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
        detail: c.responses(formatInteger(row.events, language)),
        tokens: row.tokens,
        costMicrousd: row.costMicrousd,
      }));
    }
    return (ranking === 'project' ? overview.byProject : overview.byModel).map((row) => ({
      ...row,
      client: null,
      detail: row.detail ?? c.responses(formatInteger(row.events, language)),
    }));
  }, [overview, ranking, clientMeta, c, language]);

  const cacheRows = useMemo(() => {
    if (!overview) return [];
    if (cacheMode === 'client') {
      return overview.cacheEfficiency.byClient.map((row) => ({
        key: row.id,
        name: clientMeta.get(row.id)?.label ?? clientLabels[row.id] ?? row.id,
        detail: c.measuredResponses(formatInteger(row.measuredEvents, language)),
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
  }, [cacheMode, overview, clientMeta, c, language]);

  async function refresh(): Promise<void> {
    setRefreshing(true);
    setError(false);
    try {
      const next = await window.usageMonitor.refresh(range);
      setOverview(next);
      setBootstrap(await window.usageMonitor.getBootstrapState());
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  }
  async function exportCsv(): Promise<void> {
    setWorkingAction('export');
    setError(false);
    setMessage(null);
    try {
      const result = await window.usageMonitor.exportCsv(range);
      if (!result.canceled) {
        setMessage(
          c.exportedEvents(formatInteger(result.rows, language), result.fileName ?? 'CSV'),
        );
      }
    } catch {
      setError(true);
    } finally {
      setWorkingAction(null);
    }
  }

  async function deleteImportedUsage(): Promise<void> {
    if (!window.confirm(c.confirmDelete)) return;
    setWorkingAction('delete');
    setError(false);
    setMessage(null);
    try {
      const result = await window.usageMonitor.deleteImportedUsage();
      setOverview(await window.usageMonitor.getOverview(range));
      setMessage(c.deletedEvents(formatInteger(result.deletedUsageEvents, language)));
    } catch {
      setError(true);
    } finally {
      setWorkingAction(null);
    }
  }

  async function pickSourcePath(kind: 'directory' | 'file'): Promise<void> {
    if (!window.usageMonitor.pickSourcePath) return;
    try {
      const picked = await window.usageMonitor.pickSourcePath(kind);
      if (!picked.canceled && picked.path) setSourceLocation(picked.path);
    } catch {
      setError(true);
    }
  }

  async function submitCustomSource(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!window.usageMonitor.addCustomSource) return;
    const trimmedLabel = sourceLabel.trim();
    const trimmedLocation = sourceLocation.trim();
    if (!trimmedLabel || !trimmedLocation) return;
    setWorkingAction('source');
    setError(false);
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
      setMessage(c.addedCustomSource(trimmedLabel));
    } catch {
      setError(true);
    } finally {
      setWorkingAction(null);
    }
  }

  async function removeCustomSource(id: AgentClientId, label: string): Promise<void> {
    if (!window.usageMonitor.removeCustomSource) return;
    if (!window.confirm(c.confirmRemoveCustomSource(label))) return;
    setWorkingAction('source');
    setError(false);
    setMessage(null);
    try {
      const next = await window.usageMonitor.removeCustomSource(id, range);
      setOverview(next);
      setBootstrap(await window.usageMonitor.getBootstrapState());
      setMessage(c.removedCustomSource(label));
    } catch {
      setError(true);
    } finally {
      setWorkingAction(null);
    }
  }

  function toggleLanguage(): void {
    toggleLanguagePreference();
    setError(false);
    setMessage(null);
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
                    {overview?.timeZone ?? c.localTime} · v{bootstrap?.appVersion ?? '…'}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="eyebrow">Personal Usage Monitor</p>
                <h1>{c.usageOverview}</h1>
              </>
            )}
          </div>
        </div>

        <div className="toolbar">
          <div className="range-tabs" aria-label={c.dateRange}>
            {ranges.map((item) => (
              <button
                aria-pressed={range === item.id}
                className={range === item.id ? 'range-tab active' : 'range-tab'}
                key={item.id}
                onClick={() => setRange(item.id)}
                type="button"
              >
                {c.ranges[item.id]}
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
              {workingAction === 'export' ? c.exporting : c.exportCsv}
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
            {refreshing ? c.refreshing : c.refresh}
          </button>
          <div className="display-controls">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={pixel}
              title={pixel ? c.switchToClassic : c.switchToPixel}
            >
              {pixel ? c.pixelTheme : c.classicTheme}
            </button>
            {pixel && (
              <button type="button" aria-pressed={crt === 'on'} onClick={toggleCrt}>
                {crt === 'on' ? c.crtOn : c.crtOff}
              </button>
            )}
            <button type="button" aria-pressed={compact} onClick={toggleMode}>
              {compact ? c.fullMode : c.hudMode}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              title={language === 'zh' ? c.switchToEnglish : c.switchToChinese}
            >
              {language === 'zh' ? c.languageEnglish : c.languageChinese}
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
          language={language}
        />
      ) : (
        <section className="hero-copy">
          <div>
            <span className="period-pill">
              {c.ranges[range]} · {overview?.timeZone ?? c.localTime}
            </span>
            <h2>{c.heroTitle}</h2>
            <p>{c.heroBody}</p>
          </div>
          <div className="version-chip">v{bootstrap?.appVersion ?? '0.1.0'}</div>
        </section>
      )}

      {error ? (
        <section className="notice notice-error">
          <AlertCircle size={18} />
          <div>
            <strong>{c.refreshFailed}</strong>
            <span>{c.localOperationFailed}</span>
          </div>
        </section>
      ) : null}

      {message ? (
        <section className="notice notice-success">
          <Check size={18} />
          <div>
            <strong>{c.done}</strong>
            <span>{message}</span>
          </div>
        </section>
      ) : null}
      <section className="metric-grid" aria-label={c.usageSummary}>
        <MetricCard
          detail={c.normalizedCoverage(formatPercent(normalizationCoverage, language))}
          icon={pixel ? <PixelIcon name="mana" size={48} /> : <Activity size={18} />}
          label={c.normalizedTokens}
          value={overview ? formatTokens(overview.totals.normalizedTokens, language) : '—'}
        />
        <MetricCard
          detail={c.priceCoverage(formatPercent(pricingCoverage, language))}
          icon={pixel ? <PixelIcon name="coin" size={48} /> : <Coins size={18} />}
          label={c.apiEquivalentCost}
          value={
            overview && overview.totals.pricedEvents > 0
              ? formatCost(overview.totals.apiEquivalentCostMicrousd, language)
              : c.unknown
          }
        />
        <MetricCard
          detail={c.responsesNotTurns}
          icon={pixel ? <PixelIcon name="scroll" size={48} /> : <Database size={18} />}
          label={c.usageEvents}
          value={overview ? formatInteger(overview.totals.events, language) : '—'}
        />
        {compact && (
          <article className="metric-card hud-cache">
            <div className="metric-icon">
              {pixel ? <PixelIcon name="shield" size={32} /> : <Database size={18} />}
            </div>
            <div>
              <p>{c.cacheHitRate}</p>
              <strong>
                {overallCacheRate === null ? '—' : formatCacheRate(overallCacheRate, language)}
              </strong>
              <div className="cache-progress">
                <span style={{ width: `${(overallCacheRate ?? 0) * 100}%` }} />
              </div>
            </div>
          </article>
        )}
      </section>
      {!compact && (
        <>
          {pixel && overview && <TokenLootBar tokens={overview.tokens} language={language} />}
          <section className="dashboard-grid">
            <article className="panel trend-panel">
              <PanelHeading
                eyebrow={c.observedUsage}
                title={minuteTrend ? c.todayTokenActivity : c.tokenTrend}
              >
                <div className="trend-heading-actions">
                  <span className="status-chip">
                    {minuteTrend
                      ? c.smoothedTrend(formatInteger(activeTrendBuckets, language))
                      : c.activeDays(formatInteger(activeTrendBuckets, language))}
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
                    {c.byClient}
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
                          formatTrendLabel(value, overview.trendGranularity, false, language)
                        }
                        tickLine={false}
                      />
                      <YAxis
                        axisLine={false}
                        tick={tick}
                        tickFormatter={(value: number) => formatCompact(value, language)}
                        tickLine={false}
                        width={48}
                      />
                      <Tooltip
                        content={
                          <ChartTooltip
                            granularity={overview.trendGranularity}
                            language={language}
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
                          name={c.total}
                          stroke={pixel ? '#4dc4ff' : '#8ba5ff'}
                          strokeWidth={pixel ? 3 : 2}
                          type={pixel ? 'stepAfter' : 'monotone'}
                        />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState icon={<Activity size={22} />} text={c.noUsageInRange} />
                )}
              </div>
              {pixel && overview && overview.trend.length > 0 && (
                <ActivityStrip trend={overview.trend} language={language} />
              )}
            </article>

            <article className="panel cache-panel">
              <PanelHeading
                eyebrow={c.efficiency}
                title={c.cacheHitRate}
                icon={pixel && <PixelIcon name="shield" size={32} />}
              >
                <div aria-label={c.cacheBreakdown} className="mini-tabs" role="group">
                  {(['client', 'model'] as const).map((mode) => (
                    <button
                      className={cacheMode === mode ? 'mini-tab active' : 'mini-tab'}
                      key={mode}
                      onClick={() => setCacheMode(mode)}
                      type="button"
                    >
                      {c.tabs[mode]}
                    </button>
                  ))}
                </div>
              </PanelHeading>
              {overview && overallCacheRate !== null ? (
                <>
                  <div className="cache-summary">
                    <div>
                      <strong>{formatCacheRate(overallCacheRate, language)}</strong>
                      <span>{c.ofMeasuredInputReused}</span>
                    </div>
                    <div className="cache-summary-copy">
                      <strong>
                        {c.cachedAndFresh(
                          formatTokens(overview.cacheEfficiency.cacheReadTokens, language),
                          formatTokens(overview.cacheEfficiency.uncachedInputTokens, language),
                        )}
                      </strong>
                      <span>
                        {c.measuredResponsesSummary(
                          formatInteger(overview.cacheEfficiency.measuredEvents, language),
                          formatInteger(overview.totals.events, language),
                        )}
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
                            <strong>{formatCacheRate(rate, language)}</strong>
                            <span>
                              {c.cachedTokens(formatTokens(row.cacheReadTokens, language))}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <EmptyState icon={<Database size={22} />} text={c.noComparableCacheData} />
              )}
            </article>

            <article className="panel ranking-panel">
              <div className="panel-heading ranking-heading">
                <div>
                  <p className="eyebrow">{c.attribution}</p>
                  <h3>{c.whereUsageCameFrom}</h3>
                </div>
                <div className="mini-tabs">
                  {(['client', 'project', 'model'] as const).map((mode) => (
                    <button
                      className={ranking === mode ? 'mini-tab active' : 'mini-tab'}
                      key={mode}
                      onClick={() => setRanking(mode)}
                      type="button"
                    >
                      {c.tabs[mode]}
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
                        <strong>{formatTokens(row.tokens, language)}</strong>
                        {row.costMicrousd > 0 ? (
                          <span>{formatCost(row.costMicrousd, language)}</span>
                        ) : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState icon={<FolderGit2 size={22} />} text={c.noAttributionData} />
                )}
              </div>
            </article>

            <article className="panel collector-panel">
              <PanelHeading eyebrow={c.extensibleSources} title={c.collectorHealth}>
                <div className="collector-heading-actions">
                  <span className="status-chip">
                    {c.readyCount(
                      String(collectors.filter((item) => item.availability === 'available').length),
                      String(clients.length),
                    )}
                  </span>
                  {window.usageMonitor.addCustomSource && (
                    <button
                      className="add-source-button"
                      disabled={workingAction !== null}
                      onClick={() => setAddModalOpen(true)}
                      type="button"
                    >
                      <Plus size={13} />
                      {c.addAgent}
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
                          {isCustom ? <em className="custom-tag">{c.custom}</em> : null}
                        </strong>
                        <span>
                          {collector.message
                            ? localizeCollectorMessage(collector.message, language)
                            : syncLabel(collector.lastSuccessfulSyncAt, language)}
                        </span>
                      </div>
                      <span className={`collector-state state-${collector.availability}`}>
                        {collector.availability === 'available' ? (
                          <Check size={12} />
                        ) : (
                          <AlertCircle size={12} />
                        )}
                        {c.availability[collector.availability]}
                      </span>
                      {isCustom && window.usageMonitor.removeCustomSource ? (
                        <button
                          aria-label={c.removeSource(displayName)}
                          className="remove-source-button"
                          disabled={workingAction !== null}
                          onClick={() => void removeCustomSource(collector.id, displayName)}
                          title={c.removeSource(displayName)}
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
              <PanelHeading eyebrow={c.drilldown} title={c.recentSessions} />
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
                        {session.model ?? c.unknownModel} ·{' '}
                        {c.responses(formatInteger(session.events, language))}
                      </span>
                    </div>
                    <div className="session-value">
                      <strong>{formatTokens(session.tokens, language)}</strong>
                      <span>{formatDateTime(session.lastEventAt, language)}</span>
                    </div>
                    <ChevronRight size={14} />
                  </div>
                ))}
                {overview && overview.recentSessions.length === 0 ? (
                  <EmptyState icon={<Box size={22} />} text={c.noRecentSessions} />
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
                    <p className="eyebrow">{c.registryEyebrow}</p>
                    <h3 id="add-agent-title">{c.addCustomAgentSource}</h3>
                  </div>
                  <button
                    aria-label={c.closeDialog}
                    className="modal-close"
                    onClick={() => setAddModalOpen(false)}
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>

                <label className="source-field">
                  <span>{c.agentDisplayName}</span>
                  <input
                    maxLength={48}
                    onChange={(event) => setSourceLabel(event.target.value)}
                    placeholder={c.agentDisplayNamePlaceholder}
                    required
                    type="text"
                    value={sourceLabel}
                  />
                </label>

                <label className="source-field">
                  <span>{c.logFormat}</span>
                  <select
                    onChange={(event) => setSourceFormat(event.target.value as SourceFormat)}
                    value={sourceFormat}
                  >
                    {sourceFormatOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {c.sourceFormats[option.value]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="source-field">
                  <span>{c.logLocation}</span>
                  <div className="source-path-row">
                    <input
                      maxLength={512}
                      onChange={(event) => setSourceLocation(event.target.value)}
                      placeholder={c.logLocationPlaceholder}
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
                        {c.browse}
                      </button>
                    ) : null}
                  </div>
                </label>

                <div className="source-field">
                  <span>{c.accentColor}</span>
                  <div className="swatch-row">
                    {customColorSwatches.map((hex) => (
                      <button
                        aria-label={c.selectColor(hex)}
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

                <p className="source-privacy-note">{c.privacyNote}</p>

                <div className="source-modal-actions">
                  <button
                    className="action-button"
                    onClick={() => setAddModalOpen(false)}
                    type="button"
                  >
                    {c.cancel}
                  </button>
                  <button
                    className="refresh-button"
                    disabled={
                      workingAction !== null || !sourceLabel.trim() || !sourceLocation.trim()
                    }
                    type="submit"
                  >
                    {workingAction === 'source' ? c.syncing : c.addAndSync}
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          <footer>
            <div className="footer-status">
              <span className={overview ? 'health-dot health-ready' : 'health-dot'} />
              {overview
                ? c.lastSynchronized(syncLabel(overview.lastSuccessfulSyncAt, language))
                : c.loadingLocalMetadata}
            </div>
            <div className="footer-actions">
              <span>{c.importedHistoryStaysLocal}</span>
              <button
                className="danger-button"
                disabled={workingAction !== null}
                onClick={() => void deleteImportedUsage()}
                type="button"
              >
                {pixel ? <PixelIcon name="skull" /> : <Trash2 size={13} />}
                {workingAction === 'delete' ? c.deleting : c.deleteImportedData}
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
  language,
}: Record<string, unknown> & {
  granularity: TrendGranularity;
  splitByClient: boolean;
  language: Language;
}) {
  const c = copy[language];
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
        <span>{formatTrendLabel(String(label), granularity, true, language)}</span>
        <div className="chart-tooltip-series">
          {points
            .filter((point) => point.value > 0)
            .map((point) => {
              const client = point.dataKey.split('.').at(-1) as AgentClientId;
              return (
                <div className="chart-tooltip-row" key={client}>
                  <i style={{ backgroundColor: point.color }} />
                  <span>{point.name}</span>
                  <strong>{formatTokens(point.value, language)}</strong>
                  {granularity === 'minute' ? (
                    <small>
                      {c.actual(formatTokens(point.payload.tokensByClient[client] ?? 0, language))}
                    </small>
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
      <span>{formatTrendLabel(String(label), granularity, true, language)}</span>
      <strong>{formatTokens(point.value, language)}</strong>
      {granularity === 'minute' ? (
        <small>{c.actualMinute(formatTokens(point.payload.tokens, language))}</small>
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

function formatCacheRate(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(value);
}

function formatPercent(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatInteger(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language)).format(value);
}

function formatCompact(value: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function formatTokens(value: number, language: Language = 'en'): string {
  return value < 10_000 ? formatInteger(value, language) : formatCompact(value, language);
}

function formatTrendLabel(
  value: string,
  granularity: TrendGranularity,
  detailed = false,
  language: Language = 'en',
): string {
  const date = new Date(granularity === 'minute' ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  const options: Intl.DateTimeFormatOptions =
    granularity === 'minute'
      ? detailed
        ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric' };
  return new Intl.DateTimeFormat(localeOf(language), options).format(date);
}

function formatCost(microusd: number, language: Language = 'en'): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: microusd < 10_000 ? 4 : 2,
  }).format(microusd / 1_000_000);
}

function formatDateTime(value: string, language: Language = 'en'): string {
  return new Intl.DateTimeFormat(localeOf(language), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function syncLabel(value: string | null, language: Language = 'en'): string {
  const c = copy[language];
  if (!value) return c.notSynchronizedYet;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return c.notSynchronizedYet;
  const seconds = Math.max(0, Math.round((Date.now() - parsed) / 1000));
  if (seconds < 60) return c.justNow;
  if (seconds < 3600) return c.minutesAgo(Math.floor(seconds / 60));
  if (seconds < 86_400) return c.hoursAgo(Math.floor(seconds / 3600));
  return c.daysAgo(Math.floor(seconds / 86_400));
}
