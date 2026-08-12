# EDG-4 Security Headers on Web and Backend Responses - DONE

**Epic:** `EDG`
**Audit source:** API-01
**Priority:** Blocking

## Completed Scope

- Added global Next.js response headers for CSP report-only, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, Referrer-Policy, and Permissions-Policy.
- Added backend Helmet middleware for baseline API response hardening.
- Kept CSP in report-only mode for first deployment burn-in.
- Included WebSocket and frame allowlists in the report-only policy so LiveKit and embedded provider flows can be monitored before enforcement.
- Added focused tests for the web header contract and backend Helmet registration.

## CSP Rollout Plan

1. Deploy with `Content-Security-Policy-Report-Only`.
2. Monitor browser CSP violations during notarization sessions, LiveKit rooms, signing return flows, and embedded provider surfaces.
3. Add only required third-party origins discovered during burn-in.
4. After a zero-violation burn-in window, replace report-only with enforced `Content-Security-Policy`.

## Residual Work

- HSTS at the load balancer remains cloud-side work.
- Enforcement flip should be recorded in a follow-up ticket after burn-in.
