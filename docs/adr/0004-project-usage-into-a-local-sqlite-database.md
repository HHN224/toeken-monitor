# Project usage into a local SQLite database

The monitor reads every Agent Client store without modifying it, then projects normalized Usage Events into its own local SQLite database for fast aggregation and incremental refresh. Source fingerprints and import cursors make ingestion idempotent, and the database remains disposable: it can be rebuilt from source records that still exist rather than becoming a competing source of truth.
