import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, afterEach } from 'vitest';
import { DockCommandSchema } from '../shared/dock';
import { DockPreferenceStore } from './dock-preferences';

describe('dock preferences', () => {
  const dirs: string[] = [];
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'usage-dock-'));
    dirs.push(dir);
    return { dir, store: new DockPreferenceStore(dir), file: join(dir, 'edge-dock.json') };
  }
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });
  it('defaults to a focused right-hand card and remembers a new display and checklist', () => {
    const { dir, store, file } = setup();
    const prefs = store.load();
    expect(prefs).toEqual({
      edge: 'right',
      expanded: true,
      yRatio: 0.5,
      options: {
        autoCollapseOnBlur: true,
        agents: false,
        cache: false,
        month: false,
        cost: false,
        events: false,
      },
    });
    prefs.displayId = -1234;
    prefs.yRatio = 0.9;
    prefs.edge = 'left';
    prefs.expanded = false;
    store.save(prefs);
    prefs.options.autoCollapseOnBlur = false;
    prefs.options.agents = true;
    store.save(prefs);
    expect(new DockPreferenceStore(dir).load()).toEqual(prefs);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(prefs);
  });
  it.each(['{', 'null', '{"edge":"top"}', '{"yRatio":2}', '{"options":{"month":"true"}}'])(
    'recovers safely from %s',
    (input) => {
      const { file, store } = setup();
      const defaults = store.load();
      writeFileSync(file, input);
      expect(store.load()).toEqual(defaults);
    },
  );
  it('accepts older minimal preferences and rejects unknown renderer commands', () => {
    const { file, store } = setup();
    writeFileSync(file, '{"edge":"left","expanded":false,"yRatio":0.2}');
    expect(store.load()).toMatchObject({
      edge: 'left',
      expanded: false,
      yRatio: 0.2,
      options: { autoCollapseOnBlur: true },
    });
    expect(
      DockCommandSchema.safeParse({ type: 'option', key: 'displayId', enabled: true }).success,
    ).toBe(false);
    expect(DockCommandSchema.safeParse({ type: 'drag', phase: 'move', x: 300 }).success).toBe(
      false,
    );
  });
});
