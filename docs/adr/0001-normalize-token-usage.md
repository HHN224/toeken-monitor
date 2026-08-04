# Normalize token usage into mutually exclusive categories

Agent clients and model providers report cached and reasoning tokens differently, so the monitor normalizes every usage record into uncached input, cache-read input, cache-write input, and output before aggregation. Reasoning is retained as output detail rather than added again, missing categories remain unknown rather than zero, and original source fields are preserved so historical data can be re-normalized if provider semantics change.
