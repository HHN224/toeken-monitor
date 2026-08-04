# Store response-level usage events

The monitor stores one metadata-only Usage Event per model response and derives session, project, model, client, and daily totals from those events. This creates more local rows than storing pre-aggregated totals, but preserves model switches and retries, supports reliable de-duplication of cumulative client snapshots, and avoids permanently losing detail needed for later analysis.
