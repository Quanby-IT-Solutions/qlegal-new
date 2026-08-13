# EDG-7 Minimal Public Health Response

**Epic:** `EDG`
**Audit source:** API-06
**Priority:** 30-day

## Problem / Context

`/health` returns version, uptime, and environment unauthenticated (`health.service.ts:15-23`).

## User Story

As the platform operator, I want the public probe to reveal only liveness so that version and environment intel is not free.

## Acceptance Criteria

- *Given* the public probe, *when* called, *then* it returns `{status, timestamp}` only.
- *Given* internal monitoring, *when* it needs detail, *then* a token-gated or internal-only detailed endpoint provides it.
- *Given* compose healthchecks, *when* the change lands, *then* they still pass.

## Implementation Scope

- Slim the public health response.
- Add a detailed variant behind a token gate or internal-only route.
- Verify compose healthcheck compatibility.
- Add tests for public and detailed health responses.

## Out of Scope

- Edge healthcheck target; tracked under BLG/INFRA-08.

## Technical Notes

Keep the public shape stable and minimal. Put operational detail only behind the internal or token-gated path.

## Definition of Done

Standard definition of done.

## Dependencies

None.
