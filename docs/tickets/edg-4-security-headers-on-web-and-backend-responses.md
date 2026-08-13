# EDG-4 Security Headers on Web and Backend Responses

**Epic:** `EDG`
**Audit source:** API-01
**Priority:** Blocking

## Problem / Context

There are zero security headers anywhere (`next.config.ts:16-85`; `bootstrap.ts:235-268`; edge conf): no CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, or Permissions-Policy.

## User Story

As a user of the platform, I want standard browser protections asserted on every response so that framing, sniffing, and mixed-content classes of attack are blocked.

## Acceptance Criteria

- *Given* any web response, *when* inspected, *then* it carries CSP, HSTS, `X-Frame-Options: DENY` or `frame-ancestors`, `X-Content-Type-Options: nosniff`, Referrer-Policy, and Permissions-Policy.
- *Given* the CSP rollout, *when* first deployed, *then* CSP is report-only before being enforced after a burn-in with zero violations.
- *Given* any backend API response, *when* inspected, *then* helmet's baseline headers are present.
- *Given* the LiveKit/embed surfaces, *when* CSP enforces, *then* required origins are allowlisted and sessions still function.

## Implementation Scope

- Add a `headers()` block in `next.config.ts`.
- Add helmet in `bootstrap.ts`.
- Document and execute a CSP report-only rollout plan.
- Add e2e checks for headers and LiveKit/embed compatibility.

## Out of Scope

- HSTS at the load balancer; residual cloud-side work.

## Technical Notes

CSP is the risky piece. Use report-only burn-in before enforcement to avoid breaking notarisation sessions.

## Definition of Done

Standard definition of done, plus enforced-CSP flip recorded after burn-in.

## Dependencies

None.
