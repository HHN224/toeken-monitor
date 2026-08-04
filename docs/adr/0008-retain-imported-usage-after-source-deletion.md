# Retain imported usage after source deletion

Once imported, metadata-only Usage Events remain in the monitor even if an Agent Client later prunes or deletes the source session, preserving stable historical trends. The monitor marks missing provenance without cascading deletion; only an explicit deletion inside the monitor removes archived usage, so deleting the SQLite database may lose history that can no longer be rebuilt from surviving sources.
