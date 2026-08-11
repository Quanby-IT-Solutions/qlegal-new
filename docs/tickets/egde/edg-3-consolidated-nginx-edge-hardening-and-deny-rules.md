# EDG-3 Consolidated Nginx Edge Hardening and Deny Rules

**Epic:** `EDG`
**Audit source:** API-08, API-11, INFRA-04, RL-08
**Priority:** Blocking

## Problem / Context

The edge has no `limit_req`/`limit_conn`, no `client_max_body_size`, no `server_tokens off`, and the blanket `/api/:path*` rewrite exposes metrics/docs/internal routes (`docker/nginx/staging-edge.conf:18-51`; `next.config.ts:29-36`).

## User Story

As the platform operator, I want the edge to deny internal paths, bound request rates and body sizes, and hide server tokens so that the single public reach path enforces the platform's outer limits.

## Acceptance Criteria

- *Given* `/api/v1/(metrics|docs|spec.json|internal/.*)`, *when* requested from outside, *then* the edge returns 403/404 before the app sees it, including via the Next rewrite.
- *Given* the edge config, *when* deployed, *then* `server_tokens off`, `client_max_body_size`, and `limit_req_zone` plus `limit_req` on auth-class paths are active.
- *Given* a request past `limit_req`, *when* sent, *then* the edge returns 429.
- *Given* legitimate uploads at the configured max size, *when* sent, *then* they pass.

## Implementation Scope

- Add one shared edge-config change covering all four findings.
- Add deny rules for metrics, docs, spec, and internal routes.
- Add request and connection limits for auth-class paths.
- Set `client_max_body_size` and reconcile it with FIL-5's largest legitimate route.
- Add curl-based deploy checks for denied paths and edge throttling.

## Out of Scope

- Creating `production-edge.conf`; INFRA-06 is backlog.
- App-level rate limiting; handled by THR-1 through THR-3.
- Security headers; handled by EDG-4.
- Per-route multer limits; handled by FIL-5.

## Technical Notes

This ticket owns `client_max_body_size` per the cross-epic rule, and FIL-5 must match it. Internal AI routes remain shared-token-protected in app and edge-denied.

## Definition of Done

Standard definition of done, plus staging curl evidence for each denied path.

## Dependencies

EDG-1.
