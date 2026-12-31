import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export function watcherScript(pids: number[]): string {
  const ignored = [
    ...new Set([process.pid, ...pids.filter((id) => Number.isSafeInteger(id) && id > 0)]),
  ];
  return `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$parent = [System.Diagnostics.Process]::GetProcessById(${process.pid})
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class Fullscreen {
  [StructLayout(LayoutKind.Sequential)]
  struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)]
  struct MONITORINFO { public int cbSize; public RECT rcMonitor, rcWork; public uint flags; }

  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out RECT rect);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

  static readonly uint[] ignored = { ${ignored.join(', ')} };
  public static bool Active() {
    int state;
    bool busy = SHQueryUserNotificationState(out state) == 0 &&
      (state == 2 || state == 3 || state == 4);
    IntPtr window = GetForegroundWindow();
    if (window == IntPtr.Zero) return busy;
    uint pid;
    GetWindowThreadProcessId(window, out pid);
    if (Array.IndexOf(ignored, pid) >= 0) return false;
    StringBuilder name = new StringBuilder(256);
    GetClassName(window, name, name.Capacity);
    switch (name.ToString()) {
      case "Progman": case "WorkerW": case "Shell_TrayWnd": case "Shell_SecondaryTrayWnd": return false;
    }
    if (busy) return true;

    // Use the same physical coordinates for the foreground rect and its monitor.
    IntPtr previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      RECT r;
      MONITORINFO info = new MONITORINFO();
      info.cbSize = Marshal.SizeOf(info);
      if (!GetWindowRect(window, out r) ||
          !GetMonitorInfo(MonitorFromWindow(window, 2), ref info)) return false;
      RECT m = info.rcMonitor;
      double width = Math.Max(0, Math.Min(r.Right,m.Right) - Math.Max(r.Left,m.Left));
      double height = Math.Max(0, Math.Min(r.Bottom,m.Bottom) - Math.Max(r.Top,m.Top));
      return width * height >= 0.99 * (m.Right-m.Left) * (m.Bottom-m.Top);
    } finally {
      if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
    }
  }
}
'@
$last = $null
while (-not $parent.HasExited) {
  $active = [int][Fullscreen]::Active()
  if ($active -ne $last) {
    [Console]::WriteLine("FS:$active")
    $last = $active
  }
  Start-Sleep -Milliseconds 1200
}
`;
}

function launchWatcher(pids: number[], line: (value: string) => void, failed: () => void) {
  const binary = join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  const encoded = Buffer.from(watcherScript(pids), 'utf16le').toString('base64');
  const child = spawn(
    binary,
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  const lines = createInterface({ input: child.stdout });
  lines.on('line', line);
  child.once('error', failed);
  child.once('close', failed);
  return () => {
    lines.close();
    child.kill();
  };
}

export class FullscreenGuard {
  private stopWatcher?: () => void;
  private generation = 0;
  private restarts = 0;
  private active: boolean | undefined;

  /** Relaunch budget per start(), so a persistently failing watcher cannot loop forever. */
  private static readonly maxRestarts = 3;

  constructor(
    private readonly change: (fullscreen: boolean) => void,
    private readonly launch = launchWatcher,
  ) {}

  start(pids: number[]): void {
    if (this.stopWatcher) return;
    this.restarts = 0;
    this.startWatcher(pids);
  }

  private startWatcher(pids: number[]): void {
    const generation = ++this.generation;
    const update = (value: boolean) => {
      if (generation !== this.generation || value === this.active) return;
      this.active = value;
      this.change(value);
    };
    const stop = this.launch(
      pids,
      (line) => {
        if (line === 'FS:1' || line === 'FS:0') update(line === 'FS:1');
      },
      () => {
        // A crashed watcher must not silently disable fullscreen yielding:
        // restore accessibility and relaunch unless a deliberate stop won
        // or the relaunch budget ran out.
        update(false);
        if (this.stopWatcher !== stop || generation !== this.generation) return;
        delete this.stopWatcher;
        if (this.restarts < FullscreenGuard.maxRestarts) {
          this.restarts += 1;
          this.startWatcher(pids);
        }
      },
    );
    this.stopWatcher = stop;
  }

  stop(): void {
    this.generation++;
    this.stopWatcher?.();
    delete this.stopWatcher;
    this.active = undefined;
  }
}
