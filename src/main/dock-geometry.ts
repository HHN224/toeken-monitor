import type { Point, Rectangle } from 'electron';
import type { DockPreferences, DockOptions } from '../shared/dock';

export function cardHeight(options: DockOptions): number {
  const rows = [options.month, options.cost, options.cache, options.events].filter(Boolean).length;
  return 210 + rows * 18 + (options.agents ? 78 : 0);
}

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(value, max));
}

export function dockBounds(area: Rectangle, prefs: DockPreferences): Rectangle {
  const width = Math.min(area.width, prefs.expanded ? 304 : 34);
  const height = Math.min(area.height, prefs.expanded ? cardHeight(prefs.options) : 92);
  return {
    width,
    height,
    x: area.x + (prefs.edge === 'left' ? 0 : area.width - width),
    y: area.y + Math.round(clamp(prefs.yRatio, 1) * (area.height - height)),
  };
}

export function snapDock(area: Rectangle, point: Point, offsetY: number, height: number) {
  const travel = area.height - height;
  return {
    edge: point.x < area.x + area.width / 2 ? ('left' as const) : ('right' as const),
    yRatio: travel > 0 ? clamp((point.y - offsetY - area.y) / travel, 1) : 0,
  };
}
