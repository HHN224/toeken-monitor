# Yield the desktop to an edge-docked floating widget

The compact Mini HUD was a separate browser window positioned like any other window: it fought for
z-order, drifted across displays, and covered fullscreen content. The replacement is an edge dock: a
frameless, transparent, non-resizable, taskbar-less widget pinned to the left or right edge of a
chosen display at a remembered vertical ratio. It collapses to a 34-pixel strip and expands into a
card whose visible rows are individually toggleable, and it can collapse itself when it loses focus.
Opening the dock hides the main window; a tray icon with show, expand, collapse, and quit actions and
a restore path back to the full window close the loop, so neither window is ever unreachable.

Because the dock floats over other applications, the main process must know when the person is
working fullscreen and yield. A dedicated watcher process (plain PowerShell, launched hidden with an
encoded script) polls once per 1.2 seconds: it asks the shell whether a full-screen notification state
is active, then checks the foreground window's class and DPI-aware physical coverage of its monitor.
The monitor's own process identifiers and the desktop shell windows are ignored, so the dock does not
hide itself or react to the desktop. On fullscreen the dock drops always-on-top and hides; when the
foreground clears it takes its place again. A watcher that dies without a deliberate stop restores
accessibility immediately and relaunches, bounded by a small restart budget so a persistently failing
watcher cannot spin; when the budget runs out the guard ends in a clean, restartable state rather
than wedging.

Dock preferences (edge, display, vertical ratio, expansion, visible rows) persist through a
schema-validated JSON file written atomically by temporary-file rename, and a read-only profile falls
back to in-memory defaults for the session. Dragging re-snaps the widget to whichever half of the
nearest display the cursor is in and updates the live layout; the position is only persisted when the
drag ends, so an aborted drag leaves no half-moved state behind.
