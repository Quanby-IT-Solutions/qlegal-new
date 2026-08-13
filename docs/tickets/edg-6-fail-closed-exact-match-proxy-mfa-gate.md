# EDG-6 Fail-Closed, Exact-Match Proxy MFA Gate

**Epic:** `EDG`
**Audit source:** API-05
**Priority:** 30-day

## Problem / Context

The web proxy's MFA gate fails open and `isAllowedPath` uses `startsWith` (`proxy-app-gates.ts:15-29, 109-136`). This is the same bug class as AUTH-03, but at a different layer.

## User Story

As the platform operator, I want the proxy gate to allow only exact-matched paths and deny on error so that the client-side gate cannot be widened by prefix tricks.

## Acceptance Criteria

- *Given* the allowlist, *when* matched, *then* comparison is exact or exact-prefix with terminator, never bare `startsWith`.
- *Given* a gate evaluation error, *when* it occurs, *then* the request is denied, relying on the fixed server guard from ATH-3 as authority.
- *Given* the AUTH-03-style bypass inputs, *when* replayed against the proxy, *then* they are denied.

## Implementation Scope

- Replace bare `startsWith` path checks with exact or terminator-aware matching.
- Make gate evaluation fail closed.
- Add tests using the shared regression cases from ATH-3.

## Out of Scope

- Server-side guard changes; handled by ATH-3.

## Technical Notes

Flow C applies at this layer too. Keep server-side authorization authoritative even after the proxy-side gate is corrected.

## Definition of Done

Standard definition of done.

## Dependencies

ATH-3.
