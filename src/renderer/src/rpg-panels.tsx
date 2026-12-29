import {
  builtinClients,
  type AgentClientId,
  type ClientDescriptor,
  type CollectorStatus,
  type Language,
} from '../../shared/contracts';
import type { TokenBreakdown, TrendPoint } from '../../shared/dashboard';
import { copy, localeOf } from './i18n';
import { PixelIcon } from './pixel-icons';
import { activityStrip, adventurerStats, tokenLoot } from './rpg-metrics';

export const clientLabels: Record<AgentClientId, string> = Object.fromEntries(
  builtinClients.map((client) => [client.id, client.label]),
);

function Skyline() {
  return (
    <svg className="skyline" aria-hidden="true" viewBox="0 0 160 48" shapeRendering="crispEdges">
      {/* Moon and stars */}
      <path
        fill="#fff1b6"
        d="M47 5h5v2h-4v2h-2v6h2v2h6v-2h2v-2h1v4h-2v2h-2v1h-7v-1h-2v-2h-2v-2h-1V9h2V7h4z"
      />
      <path
        fill="#e6e2f8"
        d="M26 13h1v3h-1zm-1 1h3v1h-3zm44-7h1v1h-1zm-9 15h1v1h-1zm62-10h1v5h-1zm-2 2h5v1h-5zm-16-9h1v1h-1zm35 18h1v1h-1zM13 25h1v1h-1zm65-12h1v1h-1z"
      />
      {/* Distant ridges */}
      <path
        fill="#453768"
        d="M0 46h8v-3h8v-4h6v-4h6v-3h4v-4h5v-3h6v3h4v3h5v4h9v-3h6v-4h6v-3h10v6h21v-3h8v-3h5v-4h7v3h5v5h5v4h5v4h6v4h7v4h8v3H0z"
      />
      <path
        fill="#786299"
        d="M28 32h4v-4h5v-3h6v3h4v3h-6v-2h-4v3h-4v2h-5zm84-7h5v-4h7v3h5v4h-5v-2h-4v2h-8z"
      />
      {/* Keep and pennant */}
      <path fill="#8276bd" d="M90 4h1v10h-1zM74 24h8v11h-8zm12-6h9v14h-9zm12 4h7v14h-7z" />
      <path fill="#ff5d73" d="M91 4h6v1h4v3h-6V7h-4z" />
      <path fill="#554a89" d="M78 24h4v6h5v-4h5v-8h4v11h6v-7h4v16H76v-6h2z" />
      <path
        fill="#b28ffc"
        d="M84 18v-2h2v-3h2v-2h1V9h3v3h2v3h1v1h2v2zm-12 6v-2h2v-3h2v-4h3v4h2v3h2v2zm25-2v-2h2v-3h2v-3h2v3h2v3h2v2z"
      />
      <path fill="#ffcf4a" d="M76 26h2v3h-2zm12-6h2v4h-2zm12 4h2v3h-2zm-14 9h2v-2h4v2h2v5h-8z" />
      <path fill="#302854" d="M21 47v-4h14v-3h9v-2h10v3h8v-4h8v-3h12v2h15v-3h12v4h18v4h11v7H21z" />
      <path
        fill="#100e21"
        d="M0 48v-1h14v-2h14v-2h12v2h21v-2h11v-2h7v-2h22v-2h11v3h10v2h9v2h12v2h12v2z"
      />
      {[21, 31, 37, 56, 66, 112, 119, 129, 135, 145].map((x, i) => (
        <path
          key={x}
          fill="#100e21"
          transform={`translate(${x} 47) scale(1 ${[1, 1.4, 0.8][i % 3]})`}
          d="M-1 0v-3h-4v-2h2v-2h-1v-1h2v-2h-1v-1h2v-4h2v4h2v1H2v2h2v1H3v2h2v2H1v3z"
        />
      ))}
    </svg>
  );
}

export function StatusBanner({
  tokens,
  collectors,
  clients = builtinClients,
  compact,
  language = 'en',
}: {
  tokens: number;
  collectors: CollectorStatus[];
  clients?: readonly ClientDescriptor[];
  compact: boolean;
  language?: Language;
}) {
  const c = copy[language];
  const { level, title, expProgress, nextLevelTokens } = adventurerStats(tokens, language);
  const ready = collectors.filter((item) => item.availability === 'available').length;
  return (
    <section className="status-banner" aria-label={c.adventurerStatus}>
      <div className="adventurer">
        <h2>
          {!compact && <PixelIcon name="crown" size={32} />}
          <span>Lv.{level}</span> {title}
        </h2>
        <div className="exp-line">
          {c.exp}
          <div
            className="exp-meter"
            role="progressbar"
            aria-label={c.experience}
            aria-valuenow={Math.floor(expProgress * 100)}
          >
            <span style={{ width: `${expProgress * 100}%` }} />
          </div>
          {nextLevelTokens === null ? c.maxLevel : `${Math.floor(expProgress * 100)}%`}
        </div>
        {!compact && nextLevelTokens !== null && (
          <small>
            {c.tokensToNextLevel(
              Math.ceil(nextLevelTokens - tokens).toLocaleString(localeOf(language)),
              level + 1,
            )}
          </small>
        )}
      </div>
      {!compact && <Skyline />}
      <div className="party">
        <strong>{c.partyReady(String(ready), String(clients.length))}</strong>
        <div className="party-members">
          {clients.map((client) => {
            const state =
              collectors.find((item) => item.id === client.id)?.availability ?? 'unknown';
            const label = `${client.label} · ${c.availability[state]}`;
            return (
              <span
                key={client.id}
                className={`party-member state-${state}`}
                role="img"
                title={label}
                aria-label={label}
              >
                {!compact && <PixelIcon name={client.id} size={32} accentColor={client.color} />}
                <i />
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function TokenLootBar({
  tokens,
  language = 'en',
}: {
  tokens: TokenBreakdown;
  language?: Language;
}) {
  const c = copy[language];
  const loot = tokenLoot(tokens, language);
  return (
    <section className="loot" aria-label={c.tokenLoot}>
      <div className="loot-heading">
        <h3>{c.tokenLoot}</h3>
        <div className="loot-legend">
          {loot.map(({ id, label, share, count }) => (
            <span
              key={id}
              className={id}
              title={c.tokensCount(count.toLocaleString(localeOf(language)))}
            >
              <i />
              {label} <strong>{Number((share * 100).toFixed(1))}%</strong>
            </span>
          ))}
        </div>
      </div>
      <div className="loot-bar" aria-hidden="true">
        {loot.map(({ id, share }) => (
          <span key={id} className={id} style={{ width: `${share * 100}%` }} />
        ))}
      </div>
    </section>
  );
}

export function ActivityStrip({
  trend,
  language = 'en',
}: {
  trend: TrendPoint[];
  language?: Language;
}) {
  const c = copy[language];
  return (
    <div aria-label={c.activityIntensity} role="img" className="activity-strip">
      {activityStrip(trend).map(({ tokens, intensity }, i) => (
        <i
          key={i}
          data-intensity={intensity}
          title={c.tokensCount(tokens.toLocaleString(localeOf(language)))}
        />
      ))}
    </div>
  );
}
