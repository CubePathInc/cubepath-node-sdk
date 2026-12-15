# Live answers (2026-12-15)

Answers of the production API recorded by the read-only comparison of the SDK against the REST routes it replaces,
on 2026-12-15. Each directory is one call: the REST route and its parameters (`request.json`), the REST answer
(`rest.response.json`) and the GraphQL answer of the same window (`graphql.response.json`). Given the GraphQL answer,
`cdn.getMetrics` must return the REST answer, less what the README section "GraphQL" says GraphQL does not give back
(`domain`, and `from`/`to` of the metric series). The test is `src/live_parity.test.ts`.

The zone was a test zone of our own. Its uuid is replaced by the synthetic one of the REST shape fixtures and its
domain by `cdn.example`; the counts and the times are the recorded ones.

| Directory | What it caught |
|---|---|
| `cdn-metrics-cache/` | REST counts only `HIT` and `MISS`. The zone had 2049437 requests with no cache status, 4 `CLUSTER` and 33 `ALWAYS-ONLINE`, which the SDK counted as misses (2065041 misses where REST had 15567). `graphql.response.json` is the `cdnCache` answer as received. |
| `cdn-metrics-latency/`, `cdn-metrics-latency-timeseries/` | REST rounds the percentiles to 2 decimals (26.51 where GraphQL gives 26.512). The run kept the SDK output, not the raw GraphQL answer; the SDK passed the percentiles through unchanged, so `graphql.response.json` is rebuilt from it. |
