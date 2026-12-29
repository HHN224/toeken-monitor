import { homedir } from 'node:os';
import type { DatabaseSync } from 'node:sqlite';

import {
  DashboardOverviewSchema,
  type ClientTokenBreakdown,
  type DashboardOverview,
  type RangePreset,
  type TrendGranularity,
  type TrendPoint,
} from '../../shared/dashboard';
import { agentClientIds, type AgentClientId } from '../../shared/contracts';
import type { DockSummary } from '../../shared/dock';
import { SourceRegistry } from '../collectors/source-registry';

interface DockBucket {
  age: number;
  client: string;
  events: number;
  tokens: number;
  cost: number | null;
  cached: number;
  uncached: number;
}

function summarize(buckets: DockBucket[]): DockSummary['today'] {
  let tokens = 0,
    events = 0,
    cached = 0,
    uncached = 0;
  let costMicrousd: number | null = null;
  for (const row of buckets) {
    tokens += row.tokens;
    events += row.events;
    cached += row.cached;
    uncached += row.uncached;
    if (row.cost !== null) costMicrousd = (costMicrousd ?? 0) + row.cost;
  }
  return {
    tokens,
    events,
    costMicrousd,
    cacheRate: cached + uncached ? cached / (cached + uncached) : null,
  };
}

interface AggregateRow {
  events: number;
  normalized_events: number;
  normalized_tokens: number | null;
  priced_events: number;
  cost_microusd: number | null;
  uncached_input: number | null;
  cache_read: number | null;
  cache_write: number | null;
  output: number | null;
}

export class DashboardQuery {
  public constructor(
    private readonly database: DatabaseSync,
    private readonly sources = new SourceRegistry(database, homedir()),
  ) {}

  public dockSummary(now = new Date()): DockSummary {
    // One scan, with disjoint time buckets so the three totals share the same local midnight.
    const rows = this.database
      .prepare(
        `
      SELECT CASE WHEN occurred_at_utc >= ? THEN 0 WHEN occurred_at_utc >= ? THEN 1 ELSE 2 END AS age,
             client, COUNT(*) AS events, COALESCE(SUM(normalized_total_tokens),0) AS tokens,
             SUM(api_equivalent_cost_microusd) FILTER (WHERE price_status='priced') AS cost,
             COALESCE(SUM(cache_read_tokens) FILTER (WHERE cache_read_status='known' AND uncached_input_status='known'),0) AS cached,
             COALESCE(SUM(uncached_input_tokens) FILTER (WHERE cache_read_status='known' AND uncached_input_status='known'),0) AS uncached
        FROM usage_event
       WHERE occurred_at_utc >= ?
       GROUP BY age, client
    `,
      )
      .all(
        startOfRange('today', now),
        startOfRange('7d', now),
        startOfRange('30d', now),
      ) as unknown as DockBucket[];
    const week = rows.filter((row) => row.age <= 1);
    const totals = new Map<string, number>();
    for (const row of week) totals.set(row.client, (totals.get(row.client) ?? 0) + row.tokens);
    const clients = new Map(this.sources.listAllClients().map((client) => [client.id, client]));
    const agents = [...totals]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, tokens]) => {
        const client = clients.get(id);
        return { id, tokens, label: client?.label ?? id, color: client?.color ?? '#8ba5ff' };
      });
    return {
      today: summarize(week.filter((row) => row.age === 0)),
      week: { ...summarize(week), agents },
      month: summarize(rows),
    };
  }

  public overview(range: RangePreset): DashboardOverview {
    const start = startOfRange(range);
    const filter = start ? 'WHERE usage_event.occurred_at_utc >= ?' : '';
    const parameters = start ? [start] : [];
    const trendGranularity: TrendGranularity = range === 'today' ? 'minute' : 'day';
    const { clients, collectors } = this.sources.snapshot();
    const knownClientIds = clients.map((client) => client.id);
    const aggregate = this.database
      .prepare(
        `SELECT COUNT(*) AS events,
                COALESCE(SUM(CASE WHEN normalized_total_tokens IS NOT NULL THEN 1 ELSE 0 END), 0) AS normalized_events,
                SUM(COALESCE(normalized_total_tokens, 0)) AS normalized_tokens,
                COALESCE(SUM(CASE WHEN price_status = 'priced' THEN 1 ELSE 0 END), 0) AS priced_events,
                SUM(COALESCE(api_equivalent_cost_microusd, 0)) AS cost_microusd,
                SUM(COALESCE(uncached_input_tokens, 0)) AS uncached_input,
                SUM(COALESCE(cache_read_tokens, 0)) AS cache_read,
                SUM(COALESCE(cache_write_tokens, 0)) AS cache_write,
                SUM(COALESCE(output_tokens, 0)) AS output
           FROM usage_event
           ${filter}`,
      )
      .get(...parameters) as unknown as AggregateRow;

    const overview = {
      range,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      generatedAt: new Date().toISOString(),
      lastSuccessfulSyncAt:
        collectors
          .map((collector) => collector.lastSuccessfulSyncAt)
          .filter((value): value is string => value !== null)
          .sort()
          .at(-1) ?? null,
      clients,
      totals: {
        events: aggregate.events,
        normalizedEvents: aggregate.normalized_events,
        normalizedTokens: aggregate.normalized_tokens ?? 0,
        pricedEvents: aggregate.priced_events,
        apiEquivalentCostMicrousd: aggregate.cost_microusd ?? 0,
      },
      tokens: {
        uncachedInput: aggregate.uncached_input ?? 0,
        cacheRead: aggregate.cache_read ?? 0,
        cacheWrite: aggregate.cache_write ?? 0,
        output: aggregate.output ?? 0,
      },
      cacheEfficiency: this.cacheEfficiency(filter, parameters),
      collectors,
      byClient: this.clientBreakdown(filter, parameters),
      byProject: this.namedBreakdown('project', filter, parameters),
      byModel: this.namedBreakdown('model', filter, parameters),
      trendGranularity,
      trend: this.trend(filter, parameters, trendGranularity, knownClientIds),
      recentSessions: this.recentSessions(filter, parameters),
    };
    return DashboardOverviewSchema.parse(overview);
  }

  private clientBreakdown(filter: string, parameters: string[]) {
    return this.database
      .prepare(
        `SELECT client AS id,
                COUNT(*) AS events,
                SUM(COALESCE(normalized_total_tokens, 0)) AS tokens,
                SUM(COALESCE(api_equivalent_cost_microusd, 0)) AS cost_microusd,
                SUM(CASE WHEN price_status = 'priced' THEN 1 ELSE 0 END) AS priced_events
           FROM usage_event
           ${filter}
          GROUP BY client
          ORDER BY tokens DESC`,
      )
      .all(...parameters)
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: value.id,
          events: value.events,
          tokens: value.tokens ?? 0,
          costMicrousd: value.cost_microusd ?? 0,
          pricedEvents: value.priced_events,
        };
      });
  }

  private cacheEfficiency(filter: string, parameters: string[]) {
    const measuredFilter = filter
      ? `${filter} AND usage_event.uncached_input_status = 'known'
                   AND usage_event.cache_read_status = 'known'`
      : `WHERE usage_event.uncached_input_status = 'known'
           AND usage_event.cache_read_status = 'known'`;
    const aggregate = this.database
      .prepare(
        `SELECT COUNT(*) AS measured_events,
                SUM(COALESCE(usage_event.cache_read_tokens, 0)) AS cache_read_tokens,
                SUM(COALESCE(usage_event.uncached_input_tokens, 0)) AS uncached_input_tokens
           FROM usage_event
           ${measuredFilter}`,
      )
      .get(...parameters) as Record<string, unknown>;
    const byClient = this.database
      .prepare(
        `SELECT usage_event.client AS id,
                COUNT(*) AS measured_events,
                SUM(COALESCE(usage_event.cache_read_tokens, 0)) AS cache_read_tokens,
                SUM(COALESCE(usage_event.uncached_input_tokens, 0)) AS uncached_input_tokens
           FROM usage_event
           ${measuredFilter}
          GROUP BY usage_event.client
         HAVING SUM(COALESCE(usage_event.cache_read_tokens, 0) +
                           COALESCE(usage_event.uncached_input_tokens, 0)) > 0
          ORDER BY cache_read_tokens + uncached_input_tokens DESC`,
      )
      .all(...parameters)
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: value.id,
          measuredEvents: Number(value.measured_events),
          cacheReadTokens: Number(value.cache_read_tokens ?? 0),
          uncachedInputTokens: Number(value.uncached_input_tokens ?? 0),
        };
      });
    const byModel = this.database
      .prepare(
        `SELECT COALESCE(canonical_model.id, observed_model.id,
                         'unknown:' || usage_event.client) AS id,
                usage_event.client,
                COALESCE(canonical_model.display_name, observed_model.model,
                         'Unknown model') AS name,
                COALESCE(canonical_model.provider, observed_model.provider) AS provider,
                COUNT(*) AS measured_events,
                SUM(COALESCE(usage_event.cache_read_tokens, 0)) AS cache_read_tokens,
                SUM(COALESCE(usage_event.uncached_input_tokens, 0)) AS uncached_input_tokens
           FROM usage_event
           LEFT JOIN observed_model ON observed_model.id = usage_event.observed_model_id
           LEFT JOIN canonical_model ON canonical_model.id = usage_event.canonical_model_id
           ${measuredFilter}
          GROUP BY 1, 2, 3, 4
         HAVING SUM(COALESCE(usage_event.cache_read_tokens, 0) +
                           COALESCE(usage_event.uncached_input_tokens, 0)) > 0
          ORDER BY cache_read_tokens + uncached_input_tokens DESC
          LIMIT 12`,
      )
      .all(...parameters)
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: String(value.id),
          client: value.client,
          name: String(value.name),
          provider: (value.provider as string | null) ?? null,
          measuredEvents: Number(value.measured_events),
          cacheReadTokens: Number(value.cache_read_tokens ?? 0),
          uncachedInputTokens: Number(value.uncached_input_tokens ?? 0),
        };
      });

    return {
      measuredEvents: Number(aggregate.measured_events),
      cacheReadTokens: Number(aggregate.cache_read_tokens ?? 0),
      uncachedInputTokens: Number(aggregate.uncached_input_tokens ?? 0),
      byClient,
      byModel,
    };
  }

  private namedBreakdown(kind: 'project' | 'model', filter: string, parameters: string[]) {
    const joins =
      kind === 'project'
        ? `JOIN workspace ON workspace.id = usage_event.workspace_id
           JOIN project ON project.id = workspace.project_id`
        : `LEFT JOIN observed_model ON observed_model.id = usage_event.observed_model_id
           LEFT JOIN canonical_model ON canonical_model.id = usage_event.canonical_model_id`;
    const id =
      kind === 'project' ? 'project.id' : 'COALESCE(canonical_model.id, observed_model.id)';
    const name =
      kind === 'project'
        ? 'project.name'
        : "COALESCE(canonical_model.display_name, observed_model.model, 'Unknown model')";
    const detail =
      kind === 'project' ? 'NULL' : 'COALESCE(canonical_model.provider, observed_model.provider)';
    const where = filter
      ? `${filter} AND ${kind === 'project' ? 'project.id' : id} IS NOT NULL`
      : `WHERE ${kind === 'project' ? 'project.id' : id} IS NOT NULL`;

    return this.database
      .prepare(
        `SELECT ${id} AS id,
                ${name} AS name,
                ${detail} AS detail,
                COUNT(*) AS events,
                SUM(COALESCE(normalized_total_tokens, 0)) AS tokens,
                SUM(COALESCE(api_equivalent_cost_microusd, 0)) AS cost_microusd
           FROM usage_event
           ${joins}
           ${where}
          GROUP BY ${id}, ${name}, ${detail}
          ORDER BY tokens DESC
          LIMIT 12`,
      )
      .all(...parameters)
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: value.id,
          name: value.name,
          detail: value.detail ?? null,
          events: value.events,
          tokens: value.tokens ?? 0,
          costMicrousd: value.cost_microusd ?? 0,
        };
      });
  }

  private trend(
    filter: string,
    parameters: string[],
    granularity: TrendGranularity,
    knownClientIds: readonly AgentClientId[] = agentClientIds,
  ): TrendPoint[] {
    const bucketExpression =
      granularity === 'minute'
        ? "strftime('%Y-%m-%dT%H:%M:00', occurred_at_utc, 'localtime')"
        : "strftime('%Y-%m-%d', occurred_at_utc, 'localtime')";
    const aggregateRows = this.database
      .prepare(
        `SELECT ${bucketExpression} AS date,
                SUM(COALESCE(normalized_total_tokens, 0)) AS tokens,
                SUM(COALESCE(api_equivalent_cost_microusd, 0)) AS cost_microusd
           FROM usage_event
           ${filter}
          GROUP BY date
          ORDER BY date`,
      )
      .all(...parameters) as Array<Record<string, unknown>>;
    const clientRows = this.database
      .prepare(
        `SELECT ${bucketExpression} AS date,
                client,
                SUM(COALESCE(normalized_total_tokens, 0)) AS tokens
           FROM usage_event
           ${filter}
          GROUP BY date, client
          ORDER BY date`,
      )
      .all(...parameters) as Array<Record<string, unknown>>;
    const allIds = Array.from(
      new Set<AgentClientId>([...knownClientIds, ...clientRows.map((row) => String(row.client))]),
    );
    const tokensByDate = new Map<string, ClientTokenBreakdown>();

    for (const row of clientRows) {
      const date = String(row.date);
      const client = String(row.client);
      const breakdown = tokensByDate.get(date) ?? emptyClientTokens(allIds);
      breakdown[client] = Number(row.tokens ?? 0);
      tokensByDate.set(date, breakdown);
    }

    const points: TrendPoint[] = aggregateRows.map((row) => {
      const date = String(row.date);
      const tokensByClient = tokensByDate.get(date) ?? emptyClientTokens(allIds);
      return {
        date,
        tokens: Number(row.tokens ?? 0),
        trendTokens: Number(row.tokens ?? 0),
        tokensByClient,
        trendTokensByClient: { ...tokensByClient },
        costMicrousd: Number(row.cost_microusd ?? 0),
      };
    });

    return granularity === 'minute'
      ? smoothMinuteTrend(fillMinuteTrend(points, new Date(), allIds))
      : points;
  }

  private recentSessions(filter: string, parameters: string[]) {
    return this.database
      .prepare(
        `WITH ranked AS (
           SELECT usage_event.source_session_hash AS id,
                  usage_event.client AS client,
                  project.name AS project,
                  COALESCE(canonical_model.display_name, observed_model.model) AS model,
                  usage_event.occurred_at_utc AS last_event_at,
                  COUNT(*) OVER (
                    PARTITION BY usage_event.source_session_hash, usage_event.client
                  ) AS events,
                  SUM(COALESCE(usage_event.normalized_total_tokens, 0)) OVER (
                    PARTITION BY usage_event.source_session_hash, usage_event.client
                  ) AS tokens,
                  ROW_NUMBER() OVER (
                    PARTITION BY usage_event.source_session_hash, usage_event.client
                    ORDER BY usage_event.occurred_at_utc DESC, usage_event.id DESC
                  ) AS rn
             FROM usage_event
             LEFT JOIN workspace ON workspace.id = usage_event.workspace_id
             LEFT JOIN project ON project.id = workspace.project_id
             LEFT JOIN observed_model ON observed_model.id = usage_event.observed_model_id
             LEFT JOIN canonical_model ON canonical_model.id = usage_event.canonical_model_id
             ${filter}
         )
         SELECT id, client, project, model, last_event_at, events, tokens
           FROM ranked
          WHERE rn = 1
          ORDER BY last_event_at DESC
          LIMIT 10`,
      )
      .all(...parameters)
      .map((row) => {
        const value = row as Record<string, unknown>;
        return {
          id: value.id,
          client: value.client,
          project: value.project ?? null,
          model: value.model ?? null,
          lastEventAt: value.last_event_at,
          events: value.events,
          tokens: value.tokens ?? 0,
        };
      });
  }
}

export function startOfRange(range: RangePreset, now = new Date()): string | null {
  if (range === 'all') return null;
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  if (range === '7d') date.setDate(date.getDate() - 6);
  if (range === '30d') date.setDate(date.getDate() - 29);
  return date.toISOString();
}

export function fillMinuteTrend(
  points: TrendPoint[],
  now = new Date(),
  clientIds: readonly AgentClientId[] = agentClientIds,
): TrendPoint[] {
  if (points.length === 0) return [];

  const allIds = Array.from(
    new Set<AgentClientId>([
      ...clientIds,
      ...points.flatMap((point) => Object.keys(point.tokensByClient)),
    ]),
  );
  const byMinute = new Map(points.map((point) => [point.date, point]));
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setSeconds(0, 0);
  const result: TrendPoint[] = [];

  for (const cursor = new Date(start); cursor <= end; cursor.setMinutes(cursor.getMinutes() + 1)) {
    const date = localMinuteKey(cursor);
    result.push(
      byMinute.get(date) ?? {
        date,
        tokens: 0,
        trendTokens: 0,
        tokensByClient: emptyClientTokens(allIds),
        trendTokensByClient: emptyClientTokens(allIds),
        costMicrousd: 0,
      },
    );
  }

  return result;
}

/**
 * Turns discrete per-minute calls into a readable continuous trend without changing the raw data.
 * The final scale correction preserves the total area, including near midnight and the current minute.
 */
export function smoothMinuteTrend(points: TrendPoint[], sigmaMinutes = 4): TrendPoint[] {
  if (points.length === 0) return [];
  if (!Number.isFinite(sigmaMinutes) || sigmaMinutes <= 0) {
    return points.map((point) => ({
      ...point,
      trendTokens: point.tokens,
      trendTokensByClient: { ...point.tokensByClient },
    }));
  }

  const allIds = Array.from(
    new Set<AgentClientId>([
      ...agentClientIds,
      ...points.flatMap((point) => Object.keys(point.tokensByClient)),
    ]),
  );
  const smoothedTotal = smoothValues(
    points.map((point) => point.tokens),
    sigmaMinutes,
  );
  const smoothedByClient = Object.fromEntries(
    allIds.map((client) => [
      client,
      smoothValues(
        points.map((point) => point.tokensByClient[client] ?? 0),
        sigmaMinutes,
      ),
    ]),
  ) as Record<AgentClientId, number[]>;

  return points.map((point, index) => ({
    ...point,
    trendTokens: smoothedTotal[index] ?? 0,
    trendTokensByClient: Object.fromEntries(
      allIds.map((client) => [client, smoothedByClient[client]?.[index] ?? 0]),
    ) as ClientTokenBreakdown,
  }));
}

function smoothValues(values: number[], sigmaMinutes: number): number[] {
  const radius = Math.max(1, Math.ceil(sigmaMinutes * 3));
  const kernel = Array.from({ length: radius * 2 + 1 }, (_, index) => {
    const distance = index - radius;
    return Math.exp(-(distance * distance) / (2 * sigmaMinutes * sigmaMinutes));
  });
  const kernelTotal = kernel.reduce((sum, weight) => sum + weight, 0);
  const smoothed = values.map((_, pointIndex) =>
    kernel.reduce((sum, weight, kernelIndex) => {
      const sourceIndex = pointIndex + kernelIndex - radius;
      return sum + (values[sourceIndex] ?? 0) * (weight / kernelTotal);
    }, 0),
  );
  const rawTotal = values.reduce((sum, tokens) => sum + tokens, 0);
  const smoothedTotal = smoothed.reduce((sum, tokens) => sum + tokens, 0);
  const areaCorrection = smoothedTotal > 0 ? rawTotal / smoothedTotal : 1;

  return smoothed.map((tokens) => tokens * areaCorrection);
}

function emptyClientTokens(
  clientIds: readonly AgentClientId[] = agentClientIds,
): ClientTokenBreakdown {
  return Object.fromEntries(clientIds.map((client) => [client, 0]));
}

function localMinuteKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:00`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
