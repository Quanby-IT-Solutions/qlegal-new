# Health and observability

## Health probes

| Probe         | Path                       | HTTP on failure                      | Use for                                         |
| ------------- | -------------------------- | ------------------------------------ | ----------------------------------------------- |
| Liveness      | `GET /api/v1/health/live`  | n/a (always 200 if process responds) | Docker/ECS container liveness                   |
| Readiness     | `GET /api/v1/health/ready` | **503** when PostgreSQL is down      | Compose `depends_on`, ALB/target group, CI wait |
| Compatibility | `GET /api/v1/health`       | **503** (readiness alias)            | Legacy smoke URLs                               |

Do not point container **liveness** at readiness — a database outage would restart every task in a loop.
Point load-balancer / traffic gating at **readiness**.

## Metrics

`GET /api/v1/metrics` exposes Prometheus text format (anonymous).

Key series:

| Signal                                   | Metric                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| RPS / request volume                     | `qlegal_http_requests_total`                                            |
| Latency (p95/p99 via histogram_quantile) | `qlegal_http_request_duration_seconds`                                  |
| HTTP errors                              | `qlegal_http_errors_total`                                              |
| Memory / process defaults                | `qlegal_process_*`, `qlegal_nodejs_*` (default collectors)              |
| Event-loop lag                           | `qlegal_nodejs_eventloop_lag_p99_seconds` (default collector)           |
| DB pool                                  | `qlegal_db_pool_total`, `qlegal_db_pool_idle`, `qlegal_db_pool_waiting` |
| WebSockets                               | `qlegal_websocket_connections`, `qlegal_websocket_connect_total`, …     |
| Provider calls                           | `qlegal_provider_calls_total`, `qlegal_provider_call_duration_seconds`  |

Example PromQL:

```promql
# Requests per second
sum(rate(qlegal_http_requests_total[1m]))

# p95 latency
histogram_quantile(0.95, sum(rate(qlegal_http_request_duration_seconds_bucket[5m])) by (le))

# p99 latency
histogram_quantile(0.99, sum(rate(qlegal_http_request_duration_seconds_bucket[5m])) by (le))

# Error rate
sum(rate(qlegal_http_errors_total[5m])) / sum(rate(qlegal_http_requests_total[5m]))
```

Scrape config sketch:

```yaml
scrape_configs:
  - job_name: qlegal-backend
    metrics_path: /api/v1/metrics
    static_configs:
      - targets: ["backend:3000"]
```

## Dashboards and abort alerts

Configure these in Grafana (Prometheus) or CloudWatch (metric filters / Container Insights). Thresholds below are starting points for load-test abort and production paging.

| Alert              | Condition                                                | Abort / page                            |
| ------------------ | -------------------------------------------------------- | --------------------------------------- |
| Readiness failing  | `/health/ready` non-2xx for > 1m                         | Page; stop traffic shift                |
| Error rate         | 5xx or `qlegal_http_errors_total` 5xx class > 5% for 5m  | Abort load test; page prod              |
| Latency            | p95 > 2s or p99 > 5s for 5m (adjust per SLO)             | Abort ramp; investigate                 |
| Event-loop lag     | `qlegal_nodejs_eventloop_lag_p99_seconds` > 0.5 for 2m   | Abort stress; check CPU/blocking I/O    |
| Memory             | RSS > 80% of task limit for 5m                           | Scale or abort soak                     |
| DB pool saturation | `waiting` > 0 sustained 2m or idle ≈ 0 under load        | Abort; raise pool or replicas carefully |
| WebSocket drop     | Connections fall > 50% in 1m during soak                 | Abort concurrency ramp                  |
| Provider errors    | `qlegal_provider_calls_total{result="error"}` rate spike | Abort payment-heavy scenarios           |

Load-test abort policy: fail the run when any abort alert fires during ramp/stress/soak, then capture `/api/v1/metrics` and recent logs before teardown.

## External URL checklist

Update environment secrets if they still point at the legacy combined probe:

- `STAGING_HEALTH_URL` → `…/api/v1/health/ready`
- `PRODUCTION_HEALTH_URL` → `…/api/v1/health/ready`
- ALB / target group health check path → `/api/v1/health/ready`
- ECS/container liveness → `/api/v1/health/live`

## Error tracking (Sentry)

Errors and traces report to sentry.io — two projects: `qlegal-web` (Next.js: browser, server,
proxy) and `qlegal-backend` (NestJS API + file-scan worker). The SDK is enabled only when a DSN
is set (`NEXT_PUBLIC_SENTRY_DSN` for web at **build time**, `SENTRY_DSN` for backend at runtime);
without one every hook is a no-op, so CI and local dev are unaffected.

- **Environments**: `development` / `staging` / `production` via `SENTRY_ENVIRONMENT` /
  `NEXT_PUBLIC_SENTRY_ENVIRONMENT` (falls back to `NODE_ENV`).
- **Sampling**: errors always report; traces sample at `SENTRY_TRACES_SAMPLE_RATE`
  (default `0.1`). Web client/server sample rate is fixed at `0.1` in the `sentry.*.config.ts` /
  `instrumentation-client.ts` files.
- **Releases**: the git commit SHA (`SENTRY_RELEASE`). The PM2 staging deploy exports it
  automatically; Docker builds must pass it as a build arg.
- **PII stance** (legal product): `dataCollection` is fully locked down on every runtime — no
  cookies, headers, bodies, query params, DB query data, or automatic user info. The only user
  identifier attached is the user **id** (web `AuthProvider`, backend `SessionContextService`).
  No Session Replay. Review this section before loosening anything.
- **4xx vs 5xx**: 4xx responses are expected client errors and are not reported (backend
  `HttpExceptionFilter` / `runOrpcHandler`, web TanStack Query caches). 5xx report on both sides
  of the same request and are linked by trace id.
- **Browser tunnel**: client events POST same-origin to `/monitoring` (see `tunnelRoute` in
  `apps/web/next.config.ts`) so ad blockers cannot drop them; `proxy.ts` and nginx pass it
  through to the web upstream.
- **Source maps**: uploaded at build time only when `SENTRY_AUTH_TOKEN` is present, then deleted
  from the artifacts. **OOM fallback**: if `next build` is OOM-killed on the 16 GB staging host
  after enabling upload, set `sourcemaps.disable: true` in `apps/web/next.config.ts` (or unset
  `SENTRY_AUTH_TOKEN`) and redeploy — events still report, just with minified client stacks.
- **Cross-stack trace lookup**: open the event in Sentry → Trace view shows the browser
  transaction and the Nest transaction for the same request (same-origin `/api` fetches carry
  `sentry-trace`/`baggage` headers automatically).
