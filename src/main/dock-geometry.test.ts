import { describe, it, expect } from 'vitest';
import { DockPreferencesSchema } from '../shared/dock';
import { dockBounds, snapDock, cardHeight } from './dock-geometry';

const area = { x: -1920, y: 40, width: 1920, height: 1040 };
const defaults = DockPreferencesSchema.parse({});

describe('edge placement in display-independent pixels', () => {
  it('places a 34×92 tab flush against either side of a secondary work area', () => {
    const tab = { ...defaults, expanded: false };
    expect(dockBounds(area, tab)).toEqual({ x: -34, y: 514, width: 34, height: 92 });
    expect(dockBounds(area, { ...tab, edge: 'left', yRatio: 1 })).toEqual({
      x: -1920,
      y: 988,
      width: 34,
      height: 92,
    });
  });
  it('clamps all four boundaries when resizing or losing a monitor', () => {
    expect(dockBounds(area, { ...defaults, yRatio: -1 })).toEqual({
      x: -304,
      y: 40,
      width: 304,
      height: 210,
    });
    expect(dockBounds(area, { ...defaults, yRatio: 2 }).y).toBe(870);
    const small = { x: 450, y: -150, width: 200, height: 150 };
    expect(dockBounds(small, defaults)).toEqual(small);
    expect(snapDock(small, { x: 600, y: -130 }, 5, 210)).toEqual({ edge: 'right', yRatio: 0 });
  });
  it('snaps across displays and keeps the vertical grab offset after rounding', () => {
    const pos = snapDock(area, { x: -1500, y: 735 }, 25, 210);
    expect(pos.edge).toBe('left');
    expect(dockBounds(area, { ...defaults, ...pos }).y).toBe(710);
    expect(snapDock(area, { x: -15, y: 2000 }, 20, 92)).toEqual({ edge: 'right', yRatio: 1 });
    expect(snapDock(area, { x: -15, y: 30 }, 20, 92).yRatio).toBe(0);
  });
  it('sizes the card only for displayed metrics', () => {
    expect(cardHeight({ ...defaults.options, autoCollapseOnBlur: false })).toBe(210);
    expect(cardHeight({ ...defaults.options, month: true })).toBeGreaterThan(210);
    expect(
      cardHeight({
        ...defaults.options,
        agents: true,
        cost: true,
        cache: true,
        month: true,
        events: true,
      }),
    ).toBeLessThanOrEqual(360);
  });
});
