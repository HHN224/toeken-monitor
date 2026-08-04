# Use Electron for the desktop shell

The Windows-first monitor uses Electron so its desktop shell, local ingestion workers, and UI can share the existing Node.js and TypeScript toolchain. Electron has a larger package and runtime footprint than Tauri, but avoids introducing a Rust toolchain and reduces integration risk for JSONL, SQLite, file-lock, and packaging work; the application does not remain resident after its window closes.
