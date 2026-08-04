import { useEffect, useState } from 'react';
import { Activity, AlertCircle, Coins, Database, RefreshCw, Sparkles } from 'lucide-react';

import type { BootstrapState } from '../../shared/contracts';

const clientLabels = {
  opencode: 'OpenCode',
  pi: 'Pi Agent',
  'claude-code': 'Claude Code',
  codex: 'Codex',
} as const;

export function App(): React.JSX.Element {
  const [bootstrap, setBootstrap] = useState<BootstrapState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    window.usageMonitor
      .getBootstrapState()
      .then((state) => {
        if (active) setBootstrap(state);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'Unable to load application state.');
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={18} strokeWidth={1.8} />
          </div>
          <div>
            <p className="eyebrow">Personal Usage Monitor</p>
            <h1>Usage overview</h1>
          </div>
        </div>

        <button className="refresh-button" disabled type="button">
          <RefreshCw size={15} />
          Refresh
        </button>
      </header>

      <section className="hero-copy">
        <div>
          <span className="period-pill">Today · Asia/Hong_Kong</span>
          <h2>Your local AI usage, without the conversation content.</h2>
          <p>
            The secure desktop shell is ready. Collector discovery and historical import are the
            next implementation milestone.
          </p>
        </div>
        <div className="version-chip">v{bootstrap?.appVersion ?? '0.1.0'}</div>
      </section>

      {error ? (
        <section className="notice notice-error">
          <AlertCircle size={18} />
          <div>
            <strong>Application state unavailable</strong>
            <span>{error}</span>
          </div>
        </section>
      ) : null}

      <section className="metric-grid" aria-label="Usage summary">
        <MetricCard icon={<Activity size={18} />} label="Normalized tokens" value="—" />
        <MetricCard icon={<Coins size={18} />} label="API-equivalent cost" value="—" />
        <MetricCard icon={<Database size={18} />} label="Usage events" value="—" />
      </section>

      <section className="content-grid">
        <article className="panel collector-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Local sources</p>
              <h3>Collector readiness</h3>
            </div>
            <span className="status-chip">Discovery pending</span>
          </div>

          <div className="collector-list">
            {(bootstrap?.collectors ?? []).map((collector) => (
              <div className="collector-row" key={collector.id}>
                <div className="client-icon">{clientLabels[collector.id].slice(0, 1)}</div>
                <div className="collector-copy">
                  <strong>{clientLabels[collector.id]}</strong>
                  <span>{collector.message}</span>
                </div>
                <span className="collector-state">Pending</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel empty-panel">
          <div className="empty-visual" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <p className="eyebrow">Usage trend</p>
          <h3>Waiting for the first import</h3>
          <p>Charts will appear after metadata-only Usage Events have been normalized.</p>
        </article>
      </section>

      <footer>
        <span className={bootstrap ? 'health-dot health-ready' : 'health-dot'} />
        {bootstrap ? 'Secure renderer boundary connected' : 'Connecting to main process…'}
      </footer>
    </main>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function MetricCard({ icon, label, value }: MetricCardProps): React.JSX.Element {
  return (
    <article className="metric-card">
      <div className="metric-icon">{icon}</div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  );
}
