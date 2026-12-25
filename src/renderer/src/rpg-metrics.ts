import type { TokenBreakdown, TrendPoint } from '../../shared/dashboard';

const titles = [
  [99, 'OVERCLOCK TITAN'],
  [50, 'CONTEXT ARCHMAGE'],
  [25, 'TOKEN ALCHEMIST'],
  [10, 'PROMPT KNIGHT'],
  [1, 'NOVICE SCRIBE'],
] as const;

// Level N starts at (N - 1)² × 10,000 normalized tokens in the selected range.
export function adventurerStats(tokens: number) {
  const level = Math.min(99, 1 + Math.floor(Math.sqrt(tokens / 10_000)));
  const title = titles.find(([minimum]) => level >= minimum)![1];
  const start = (level - 1) ** 2 * 10_000;
  const nextLevelTokens = level === 99 ? null : level ** 2 * 10_000;
  const expProgress = nextLevelTokens === null ? 1 : (tokens - start) / (nextLevelTokens - start);
  return { level, title, expProgress, nextLevelTokens };
}

const resources = [
  ['cacheRead', 'Cache read'],
  ['uncachedInput', 'Uncached input'],
  ['cacheWrite', 'Cache write'],
  ['output', 'Output'],
] as const;

export function tokenLoot(tokens: TokenBreakdown) {
  const total = resources.reduce((sum, [id]) => sum + tokens[id], 0);
  return resources.map(([id, label]) => ({
    id,
    label,
    count: tokens[id],
    share: total ? tokens[id] / total : 0,
  }));
}

// Combine adjacent minutes on long timelines, keeping quiet intervals visible.
export function activityStrip(trend: Pick<TrendPoint, 'tokens'>[]) {
  const count = Math.min(64, trend.length);
  const buckets = Array<number>(count).fill(0);
  trend.forEach(({ tokens }, index) => {
    const bucket = Math.floor((index * count) / trend.length);
    buckets[bucket] = (buckets[bucket] ?? 0) + tokens;
  });
  const peak = Math.max(0, ...buckets);
  return buckets.map((tokens) => ({
    tokens,
    intensity: peak ? Math.ceil((tokens / peak) * 4) : 0,
  }));
}
