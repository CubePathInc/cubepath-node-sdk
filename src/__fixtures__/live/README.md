# Live answers (2026-12-15)

Answers of the production API recorded by the read-only comparison of the SDK against the REST routes it replaces,
on 2026-12-15. Each directory is one call: the REST route and its parameters (`request.json`), the REST answer
(`rest.response.json`) and the GraphQL answer of the same window (`graphql.response.json`). Given the GraphQL answer,
`cdn.getMetrics` and `cdn.securityAnalytics` must return the REST answer, less what the README section "GraphQL" says
GraphQL does not give back (`domain`, `from`/`to` of the metric series, `retention_days` and `visitor_data_visible`). The
test is `src/live_parity.test.ts`.

The zone was a test zone of our own. Its uuid is replaced by the synthetic one of the REST shape fixtures and its
domain by `cdn.example`; the counts and the times are the recorded ones.

| Directory | What it caught |
|---|---|
| `cdn-metrics-cache/` | REST counts only `HIT` and `MISS`. The zone had 2049437 requests with no cache status, 4 `CLUSTER` and 33 `ALWAYS-ONLINE`, which the SDK counted as misses (2065041 misses where REST had 15567). `graphql.response.json` is the `cdnCache` answer as received. |
| `cdn-metrics-latency/`, `cdn-metrics-latency-timeseries/` | REST rounds the percentiles to 2 decimals (26.51 where GraphQL gives 26.512). The run kept the SDK output, not the raw GraphQL answer; the SDK passed the percentiles through unchanged, so `graphql.response.json` is rebuilt from it. |
| `cdn-security-analytics-rule/`, `cdn-security-analytics-reason/` | REST labels the rows by rule with the protections of the platform (`attack_live` is "Under attack", `bf_js` "Bot protection: browser signals", and so on for 6 more) and four reasons with a readable name; the SDK gave the key for those 8 rows by rule (the reasons it named with a table of its own, now gone). The GraphQL field had no such label then: `graphql.response.json` is the rows the field gave (`label` is the key) with `displayLabel` and `resolvedRule` added as the service of 2026-12-15 works them out (the zone has no rule of its own that a key names, so the `r<hex>_blk` keys are `unknown`). Each `displayLabel` was worked out with the rules of the service and checked against the REST label, not copied from it. |
