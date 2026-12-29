import { describe, it, expect, vi } from 'vitest';
import { FullscreenGuard, watcherScript } from './fullscreen-guard';

function fixture() {
  const events = vi.fn();
  const kill = vi.fn();
  const launch = vi.fn(
    (_pids: number[], _line: (line: string) => void, _error: () => void) => kill,
  );
  const guard = new FullscreenGuard(events, launch);
  guard.start([123]);
  const [, line, fail] = launch.mock.calls[0]!;
  return { guard, events, launch, kill, line, fail };
}

describe('fullscreen watcher lifecycle', () => {
  it('starts once, ignores noise and emits only valid transitions', () => {
    const { guard, events, line, launch } = fixture();
    guard.start([123]);
    expect(launch).toHaveBeenCalledOnce();
    ['FS:1', 'FS:1', 'FS:11', 'other FS:0', 'FS:0', 'FS:0', 'FS:1'].forEach(line);
    expect(events.mock.calls).toEqual([[true], [false], [true]]);
  });
  it('discards late notifications after stop, even after re-entry', () => {
    const { guard, events, kill, line, fail, launch } = fixture();
    line('FS:1');
    guard.stop();
    guard.stop();
    expect(kill).toHaveBeenCalledOnce();
    fail();
    guard.start([]);
    line('FS:0');
    launch.mock.calls[1]![1]('FS:1');
    expect(events.mock.calls).toEqual([[true], [true]]);
  });
  it('restores accessibility on watcher failure', () => {
    const { events, line, fail } = fixture();
    line('FS:1');
    fail();
    fail();
    expect(events.mock.calls).toEqual([[true], [false]]);
  });
  it('passes only numeric application PIDs to the watcher', () => {
    const script = watcherScript([123, 123, 456, -1, NaN]);
    expect(script).toContain(`{ ${[...new Set([process.pid, 123, 456])].join(', ')} }`);
    expect(script).not.toContain('NaN');
  });
});
