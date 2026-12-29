import type { Language } from '../../shared/contracts';
import type { TokenBreakdown, TrendPoint } from '../../shared/dashboard';
import { copy, type RankId } from './i18n';

const titles = [
  [99, 'titan'],
  [50, 'archmage'],
  [25, 'alchemist'],
  [10, 'knight'],
  [1, 'novice'],
] as const satisfies ReadonlyArray<readonly [number, RankId]>;

// Level N starts at (N - 1)² × 10,000 normalized tokens in the selected range.
export function adventurerStats(tokens: number, language: Language = 'en') {
  const level = Math.min(99, 1 + Math.floor(Math.sqrt(tokens / 10_000)));
  const title = copy[language].ranks[titles.find(([minimum]) => level >= minimum)![1]];
  const start = (level - 1) ** 2 * 10_000;
  const nextLevelTokens = level === 99 ? null : level ** 2 * 10_000;
  const expProgress = nextLevelTokens === null ? 1 : (tokens - start) / (nextLevelTokens - start);
  return { level, title, expProgress, nextLevelTokens };
}

const resources = ['cacheRead', 'uncachedInput', 'cacheWrite', 'output'] as const;

export function tokenLoot(tokens: TokenBreakdown, language: Language = 'en') {
  const total = resources.reduce((sum, id) => sum + tokens[id], 0);
  return resources.map((id) => ({
    id,
    label: copy[language].tokenKinds[id],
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
