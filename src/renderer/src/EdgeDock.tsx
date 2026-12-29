import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Maximize2,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';

import type { DockOptions, DockState, DockSummary, EdgeDockApi } from '../../shared/dock';
import { copy } from './i18n';
import { formatCacheRate, formatCost, formatInteger, formatTokens } from './format';
import { PixelIcon } from './pixel-icons';
import { Skyline } from './rpg-panels';

function useDockDrag(api: EdgeDockApi) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  function finish() {
    if (!start.current) return;
    start.current = null;
    api.command({ type: 'drag', phase: 'end' });
  }

  return {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0) return;
      moved.current = false;
      start.current = { x: event.screenX, y: event.screenY };
      event.currentTarget.setPointerCapture(event.pointerId);
      api.command({ type: 'drag', phase: 'start' });
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      const from = start.current;
      if (
        !from ||
        (!moved.current && Math.hypot(event.screenX - from.x, event.screenY - from.y) < 4)
      )
        return;
      moved.current = true;
      api.command({ type: 'drag', phase: 'move' });
    },
    onLostPointerCapture: finish,
    onPointerUp: finish,
    onPointerCancel: finish,
    onClickCapture(event: React.MouseEvent) {
      if (moved.current && event.detail > 0) event.stopPropagation();
    },
  };
}

export function EdgeDock({ api }: { api: EdgeDockApi }) {
  const [state, setState] = useState<DockState | null>(null);
  const drag = useDockDrag(api);
  useEffect(() => api.subscribe(setState), [api]);
  useLayoutEffect(() => {
    if (!state) return;
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.lang = state.language === 'zh' ? 'zh-CN' : 'en';
  }, [state]);
  if (!state) return null;

  const c = copy[state.language];
  const logo =
    state.theme === 'pixel' ? <PixelIcon name="mana" size={22} /> : <Sparkles size={18} />;
  const Expand = state.edge === 'right' ? ChevronLeft : ChevronRight;
  return (
    <main className="edge-dock" data-edge={state.edge}>
      {state.expanded ? (
        <DockCard api={api} state={state}>
          <button className="dock-drag" aria-label={c.moveDock} title={c.moveDock} {...drag}>
            <GripVertical size={16} />
            {logo} {state.language === 'zh' ? 'Token' : 'Tokens'}
          </button>
        </DockCard>
      ) : (
        <button
          className="edge-handle"
          title={c.expandDock}
          aria-label={c.expandDock}
          {...drag}
          onClick={() => api.command({ type: 'expand' })}
        >
          {logo}
          <Expand size={18} />
          <GripVertical size={14} />
        </button>
      )}
    </main>
  );
}

type CardProps = { api: EdgeDockApi; state: DockState; children: React.ReactNode };

function DockCard({ api, state, children }: CardProps) {
  const [settings, setSettings] = useState(false);
  const [summary, setSummary] = useState<DockSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const version = useRef(0);
  const refreshing = useRef(false);
  const { options, language, theme, edge } = state;
  const c = copy[language];
  const Collapse = edge === 'right' ? ChevronRight : ChevronLeft;

  useEffect(() => {
    let active = true;
    async function read() {
      if (document.hidden || refreshing.current) return;
      const sequence = ++version.current;
      try {
        const data = await api.getSummary();
        if (active && version.current === sequence) {
          setSummary(data);
          setError(false);
        }
      } catch {
        if (active && sequence === version.current) setError(true);
      }
    }
    void read();
    const timer = window.setInterval(read, 30000);
    document.addEventListener('visibilitychange', read);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, [api]);

  async function refresh() {
    version.current++;
    refreshing.current = true;
    setBusy(true);
    try {
      setSummary(await api.getSummary(true));
      setError(false);
    } catch {
      setError(true);
    } finally {
      refreshing.current = false;
      setBusy(false);
    }
  }

  const labels: Record<keyof DockOptions, string> = {
    month: c.dockMonth,
    cost: c.apiEquivalentCost,
    cache: c.cacheHitRate,
    events: c.dockEvents,
    agents: c.dockAgents,
    autoCollapseOnBlur: c.autoCollapse,
  };
  const extra = options.cost || options.cache || options.events || options.month || options.agents;

  return (
    <div
      className="dock-card"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setSettings(false);
      }}
    >
      <header>
        {children}
        <button
          aria-expanded={settings}
          aria-label={c.dockSettings}
          title={c.dockSettings}
          onClick={() => setSettings(!settings)}
        >
          <Settings size={16} />
        </button>
        <button
          aria-label={c.refresh}
          title={c.refresh}
          disabled={busy}
          onClick={() => void refresh()}
        >
          <RefreshCw className={busy ? 'spin' : ''} size={15} />
        </button>
        <button
          aria-label={c.returnToMain}
          title={c.returnToMain}
          onClick={() => api.command({ type: 'restore' })}
        >
          <Maximize2 size={15} />
        </button>
        <button
          aria-label={c.collapseDock}
          title={c.collapseDock}
          onClick={() => api.command({ type: 'collapse' })}
        >
          <Collapse size={20} />
        </button>
      </header>
      {settings && (
        <div
          className="dock-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSettings(false);
          }}
        >
          <section className="dock-settings" role="dialog" aria-label={c.dockSettings}>
            {(Object.keys(labels) as Array<keyof DockOptions>).map((key) => (
              <label key={key}>
                {labels[key]}
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) => api.command({ type: 'option', key, enabled: e.target.checked })}
                />
              </label>
            ))}
          </section>
        </div>
      )}
      {error && <small role="alert">{c.refreshFailed}</small>}
      <div className="dock-totals">
        {(['today', 'week'] as const).map((period) => {
          const today = period === 'today';
          const value = summary?.[period].tokens;
          const number = value === undefined ? '—' : formatInteger(value, language);
          return (
            <div key={period}>
              <span>
                {today ? <Sun size={15} /> : <CalendarDays size={15} />}
                {today ? c.dockToday : c.dockWeek}
                {language === 'zh' ? ' Token' : ''}
              </span>
              <strong title={number}>
                {value !== undefined && number.length > 12 ? formatTokens(value, language) : number}
              </strong>
            </div>
          );
        })}
      </div>
      {extra && summary && <DockDetails state={state} summary={summary} />}
      {!extra && theme === 'pixel' && <Skyline />}
    </div>
  );
}

function DockDetails({ state, summary }: { state: DockState; summary: DockSummary }) {
  const { language, options } = state;
  const c = copy[language];
  const { today, week, month } = summary;
  const rows: [string, (value: DockSummary['today']) => string][] = [];
  if (options.cost)
    rows.push([
      c.apiEquivalentCost,
      (v) => (v.costMicrousd === null ? '—' : formatCost(v.costMicrousd, language)),
    ]);
  if (options.cache)
    rows.push([
      c.cacheHitRate,
      (v) => (v.cacheRate === null ? '—' : formatCacheRate(v.cacheRate, language)),
    ]);
  if (options.events) rows.push([c.dockEvents, (v) => formatInteger(v.events, language)]);

  return (
    <section className="dock-details">
      {options.month && (
        <div className="dock-month">
          {c.dockMonth}
          <b>{formatInteger(month.tokens, language)}</b>
        </div>
      )}
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th />
              <th>{c.dockToday}</th>
              <th>{c.dockWeek}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, format]) => (
              <tr key={label}>
                <th>{label}</th>
                {[today, week].map((value, i) => (
                  <td key={i} title={format(value)}>
                    {format(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {options.agents && (
        <div className="dock-agents">
          <b>
            {c.dockAgents} · {c.dockWeek}
          </b>
          {week.agents.length === 0 && <div>{c.noUsageInRange}</div>}
          {week.agents.map((agent) => (
            <div key={agent.id}>
              <span title={agent.label}>{agent.label}</span>
              <div>
                <i
                  style={{
                    background: agent.color,
                    width: (100 * agent.tokens) / Math.max(1, week.tokens) + '%',
                  }}
                />
              </div>
              <span title={formatInteger(agent.tokens, language)}>
                {formatTokens(agent.tokens, language)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
