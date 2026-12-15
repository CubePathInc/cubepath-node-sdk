# Live answers (2026-12-15)

Answers of the production API recorded by the read-only comparison of the SDK against the REST routes it replaces,
on 2026-12-15. Each directory is one call: the REST route and its parameters (`request.json`), the REST answer
(`rest.response.json`) and the GraphQL answer of the same window (`graphql.response.json`; the table says which were
rebuilt). Given the GraphQL answer, `cdn.getMetrics` and `cdn.securityAnalytics` must return the REST answer, less what
the README section "GraphQL" says GraphQL does not give back (`domain`, `from`/`to` of the metric series,
`retention_days` and `visitor_data_visible`). The test is `src/live_parity.test.ts`.

The zone was a test zone of our own. Its uuid is replaced by the synthetic one of the REST shape fixtures and its
domain by `cdn.example`; the counts and the times are the recorded ones.

| Directory | What it caught |
|---|---|
| `cdn-metrics-cache/` | REST counts only `HIT` and `MISS`. The zone had 2049437 requests with no cache status, 4 `CLUSTER` and 33 `ALWAYS-ONLINE`, which the SDK counted as misses (2065041 misses where REST had 15567). `graphql.response.json` is the `cdnCache` answer as received. |
| `cdn-metrics-latency/`, `cdn-metrics-latency-timeseries/` | REST rounds the percentiles to 2 decimals (26.51 where GraphQL gives 26.512). The run kept the SDK output, not the raw GraphQL answer; the SDK passed the percentiles through unchanged, so `graphql.response.json` is rebuilt from it. |
| `cdn-security-analytics-rule/`, `cdn-security-analytics-reason/` | REST labels the rows by rule with the protections of the platform (`attack_live` is "Under attack", `bf_js` "Bot protection: browser signals", and so on for 6 more) and four reasons with a readable name; the SDK gave the key for those 8 rows by rule (the reasons it named with a table of its own, now gone). The run recorded the SDK output, not the GraphQL answer, and the field had no `displayLabel` then, so `graphql.response.json` is rebuilt from the REST answer of the same call: per REST row its key and counters, `label` the key (what the field gives by rule and by reason), `displayLabel` worked out with a copy of the tables of the service of 2026-12-15 (the managed protections, the four reason names; the zone has no rule of its own that a key names) and checked equal to the REST label, and by rule only `resolvedRule` (the `r<hex>_blk` keys are `unknown`). These two tests therefore prove that the SDK takes the label from `displayLabel` and keeps the REST shape; that the service gives these labels is checked by the tests of cubepath-graphql and by the live smoke against the image that serves `displayLabel`, not here. |
