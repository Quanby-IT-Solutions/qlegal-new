# EDG-8 Whitelist Error Details Keys in Production

**Epic:** `EDG`
**Audit source:** API-07
**Priority:** 30-day

## Problem / Context

`http-exception.filter.ts:41-55` echoes arbitrary non-standard exception keys to clients.

## User Story

As the platform operator, I want production error bodies limited to known-safe keys so that internal context cannot leak through exception shapes.

## Acceptance Criteria

- *Given* production, *when* an exception serializes, *then* only whitelisted keys (`message`, `code`, validation issues) are echoed.
- *Given* development, *when* serializing, *then* full detail remains for debugging.
- *Given* existing clients, *when* handling errors, *then* the whitelisted shape is sufficient.

## Implementation Scope

- Add a production key whitelist in the HTTP exception filter.
- Verify frontend error handling uses only the whitelisted shape.
- Add tests for production and development serialization.

## Out of Scope

None adjacent. Stack traces do not leak today per audit positive assurance.

## Technical Notes

Prefer an explicit allowlist over trying to strip known-dangerous keys. Keep validation issues available because clients may depend on them.

## Definition of Done

Standard definition of done.

## Dependencies

None.
