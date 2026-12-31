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
  it('relaunches the watcher when it crashes unexpectedly', () => {
    const events = vi.fn();
    const launch = vi.fn(
      (_pids: number[], _line: (line: string) => void, _error: () => void) => vi.fn(),
    );
    const guard = new FullscreenGuard(events, launch);
    guard.start([123]);
    const [, line, fail] = launch.mock.calls[0]!;
    line('FS:1');
    fail();
    expect(launch).toHaveBeenCalledTimes(2);
    const [, replacementLine] = launch.mock.calls[1]!;
    replacementLine('FS:1');
    expect(events.mock.calls).toEqual([[true], [false], [true]]);
  });
  it('a deliberate stop does not relaunch the watcher', () => {
    const events = vi.fn();
    const launch = vi.fn(
      (_pids: number[], _line: (line: string) => void, _error: () => void) => vi.fn(),
    );
    const guard = new FullscreenGuard(events, launch);
    guard.start([123]);
    guard.stop();
    const [, , fail] = launch.mock.calls[0]!;
    fail();
    expect(launch).toHaveBeenCalledOnce();
    guard.start([]);
    expect(launch).toHaveBeenCalledTimes(2);
  });
  it('gives up relaunching after a bounded number of crashes', () => {
    const events = vi.fn();
    const launch = vi.fn(
      (_pids: number[], _line: (line: string) => void, _error: () => void) => vi.fn(),
    );
    const guard = new FullscreenGuard(events, launch);
    guard.start([123]);
    for (let index = 0; index < 4; index += 1) {
      const [, , fail] = launch.mock.calls.at(-1)!;
      fail();
    }
    expect(launch).toHaveBeenCalledTimes(4);
    guard.start([123]);
    expect(launch).toHaveBeenCalledTimes(5);
  });
  it('passes only numeric application PIDs to the watcher', () => {
    const script = watcherScript([123, 123, 456, -1, NaN]);
    expect(script).toContain(`{ ${[...new Set([process.pid, 123, 456])].join(', ')} }`);
    expect(script).not.toContain('NaN');
  });
});
