# EDG-2 Disable Swagger in Production; Token-Gate Metrics

**Epic:** `EDG`
**Audit source:** API-02, API-03
**Priority:** Blocking

## Problem / Context

OpenAPI spec and Scalar UI mount unauthenticated (`swagger.config.ts:53-59, 67-80`; `bootstrap.ts:259`), including the full Better Auth surface. `/api/v1/metrics` is also `@AllowAnonymous()` (`metrics.controller.ts:7-17`).

## User Story

As the platform operator, I want docs absent and metrics token-gated in production so that the API surface and operational data are not public reconnaissance.

## Acceptance Criteria

- *Given* production, *when* booting, *then* `setupSwagger` is skipped and `/docs` plus `/spec.json` return 404 from the app itself.
- *Given* `/api/v1/metrics`, *when* called without `Authorization: Bearer ${METRICS_SCRAPE_TOKEN}`, *then* 401 is returned.
- *Given* `/api/v1/metrics`, *when* called with the configured bearer token, *then* metrics return.
- *Given* non-production, *when* booting, *then* docs still mount for developers.

## Implementation Scope

- Env-gate Swagger setup in the backend bootstrap path.
- Add a scrape-token guard for the metrics endpoint.
- Add `METRICS_SCRAPE_TOKEN` to validated env.
- Add tests for production docs absence, non-production docs availability, and metrics auth.

## Out of Scope

- Edge-level deny for the same paths; handled by EDG-3 as defense in depth.

## Technical Notes

Gate via validated env per project convention. `METRICS_SCRAPE_TOKEN` coordinates with CFG-7's compose contract.

## Definition of Done

Standard definition of done.

## Dependencies

None.
