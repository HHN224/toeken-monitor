# Localize the interface at render time over verbatim stored data

The monitor is used on Windows desktops where Simplified Chinese is the working language, but its
stored data and its diagnostics are English by construction. The interface is localized through a
single copy table per language in the renderer, where the English table defines the `Copy` type and
the Chinese table must satisfy it, so a missing translation is a compile error rather than a blank
label at runtime. Selecting Chinese also switches the locale used for number, currency, and date
formatting to `zh-CN`; English keeps the system default it always used.

The language choice persists in the renderer's local storage and is echoed into the main process, so
the tray menu and dock labels follow the same setting. Collector diagnostics present the harder
problem: they are written into SQLite verbatim at import time and must remain stable identifiers for
comparison, so translating them in place would corrupt history. Known diagnostic strings and numeric
patterns are therefore recognized and translated at render time, and any unrecognized diagnostic
falls back to its stored English text. Toggling the language re-renders the current view in place,
preserving in-progress state such as an active error notice, so a failed operation does not silently
recover into apparent success when the language changes.

The consequence is a deliberate split: data stays language-neutral and durable, while presentation
absorbs localization. Adding a third language means adding one copy table and extending the language
enum; no stored record needs rewriting.
