# Concurrency tests

Question: if many people send a booking for the same free slot at the same time, does exactly one win?

## Local runs
- Run at: 2026-11-27T23:00:46.420Z (UTC), 28 Nov 2026 01:00 Cairo time.
- Target: `wrangler dev --local` with the same Worker code (`worker/src/index.js`) and the same `worker/schema.sql`, on a fresh local D1 database.
- Difference from production: the rate limit (10 booking requests per 10 minutes per address) was bypassed ONLY in this local test, by sending a different `CF-Connecting-IP` value on each request. Without that, most requests would return 429 and say nothing about double booking. The rate limit on the live Worker was not changed.
- All requests were fired together with `Promise.all`. This tests integrity under concurrent load, not the same millisecond arrival.
- The addresses used were made-up private values and are not in the log.

| Requests | 201 created | 409 taken | avg ms | p95 ms | max ms |
|---|---|---|---|---|---|
| 2 | 1 | 1 | 43.5 | 55.9 | 55.9 |
| 20 | 1 | 19 | 134.5 | 143.6 | 143.8 |
| 100 | 1 | 99 | 334.3 | 395.9 | 395.9 |

After each run the database held exactly one active booking for that slot. Raw per-request log: `concurrency-local.json`.

## Live run
- Run at: 2026-11-27T23:00:34.026Z (UTC).
- Target: the production Worker, 2 simultaneous requests for one free slot. Result: one 201 and one 409. Latency (browser to Worker, with network): 928 ms and 847 ms. Raw log: `concurrency-live.json`.
- The test rows were deleted afterwards.

Names and phone numbers in the requests were fake test values.
