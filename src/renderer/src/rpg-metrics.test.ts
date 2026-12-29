import { describe, expect, it } from 'vitest';
import { activityStrip, adventurerStats, tokenLoot } from './rpg-metrics';

describe('adventurer stats', () => {
  it('tracks progress within each level, resetting on the threshold', () => {
    expect(adventurerStats(0)).toEqual({
      level: 1,
      title: 'NOVICE SCRIBE',
      expProgress: 0,
      nextLevelTokens: 10_000,
    });
    expect(adventurerStats(9999).expProgress).toBeCloseTo(0.9999);
    expect(adventurerStats(10_000)).toMatchObject({
      level: 2,
      expProgress: 0,
      nextLevelTokens: 40_000,
    });
    expect(adventurerStats(125_000)).toMatchObject({
      level: 4,
      expProgress: 0.5,
      nextLevelTokens: 160_000,
    });
  });

  it.each([
    [810_000, 10, 'PROMPT KNIGHT'],
    [5_760_000, 25, 'TOKEN ALCHEMIST'],
    [24_010_000, 50, 'CONTEXT ARCHMAGE'],
    [96_040_000, 99, 'OVERCLOCK TITAN'],
  ] as const)('changes title at %i tokens', (tokens, level, title) => {
    expect(adventurerStats(tokens - 1).title).not.toBe(title);
    expect(adventurerStats(tokens)).toMatchObject({ level, title });
  });

  it('stops at level 99 with a full bar', () => {
    expect(adventurerStats(Number.MAX_SAFE_INTEGER)).toEqual({
      level: 99,
      title: 'OVERCLOCK TITAN',
      expProgress: 1,
      nextLevelTokens: null,
    });
  });
});

it('uses the sum of the four loot types and handles empty ranges', () => {
  expect(
    tokenLoot({ cacheRead: 4, uncachedInput: 2, cacheWrite: 1, output: 1 }).map(
      (item) => item.share,
    ),
  ).toEqual([0.5, 0.25, 0.125, 0.125]);
  expect(
    tokenLoot({ cacheRead: 0, uncachedInput: 0, cacheWrite: 0, output: 0 }).map(
      (item) => item.share,
    ),
  ).toEqual([0, 0, 0, 0]);
});

it('bounds the activity strip and preserves raw activity, including zeroes', () => {
  const points = Array.from({ length: 128 }, (_, index) => ({
    tokens: index < 2 ? 20 : index === 127 ? 10 : 0,
  }));
  const strip = activityStrip(points);
  expect(strip).toHaveLength(64);
  expect(strip[0]).toEqual({ tokens: 40, intensity: 4 });
  expect(strip[1]).toEqual({ tokens: 0, intensity: 0 });
  expect(strip.at(-1)).toEqual({ tokens: 10, intensity: 1 });
  expect(activityStrip([{ tokens: 0 }])).toEqual([{ tokens: 0, intensity: 0 }]);
  expect(activityStrip([])).toEqual([]);
});

it('localizes adventurer titles and token loot labels', () => {
  expect(adventurerStats(0, 'zh').title).toBe('新手抄写员');
  expect(adventurerStats(96_040_000, 'zh').title).toBe('超频泰坦');
  expect(
    tokenLoot({ cacheRead: 4, uncachedInput: 2, cacheWrite: 1, output: 1 }, 'zh').map(
      (item) => item.label,
    ),
  ).toEqual(['缓存读取', '未缓存输入', '缓存写入', '输出']);
  expect(tokenLoot({ cacheRead: 4, uncachedInput: 2, cacheWrite: 1, output: 1 })[0]?.label).toBe(
    'Cache read',
  );
});
