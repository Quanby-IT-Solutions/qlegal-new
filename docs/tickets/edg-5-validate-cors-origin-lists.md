# EDG-5 Validate CORS Origin Lists

**Epic:** `EDG`
**Audit source:** API-04
**Priority:** 30-day

## Problem / Context

Origins are split from env with no empty or wildcard rejection (`app.config.ts:35-38`).

## User Story

As the platform operator, I want malformed origin config to fail loudly so that a stray comma or `*` can never widen CORS.

## Acceptance Criteria

- *Given* the parsed origin list, *when* it contains an empty string, `*`, or a non-https origin in production, *then* boot fails with a clear error.
- *Given* a valid list, *when* parsed, *then* entries are trimmed and behaviour is unchanged.

## Implementation Scope

- Add validation and filtering in app config.
- Add tests for empty values, wildcard values, production non-https values, and valid trimmed lists.

## Out of Scope

- The allowlist mechanism itself; audit Area 7 already marks it correct.

## Technical Notes

Keep the production rule stricter than local development so local http origins can still work when appropriate.

## Definition of Done

Standard definition of done.

## Dependencies

None.
