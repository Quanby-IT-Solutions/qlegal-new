# Phase 5 — Intermediate Findings: API/Transport Security, Next.js Edge & Real-time

**Scope:** Audit Areas 7 & 14. Read-only. No files were created or modified.

---

## 1. Executive summary (Phase 5 scope only)

**Provisional verdict for Areas 7–14: NO-GO on Area 7; Area 14 is the cleanest area of the entire audit.**

The split here is sharp. Area 14 (WebSockets/LiveKit) is effectively clean — the Socket.IO gateway authenticates from handshake cookies, re-authorises on every privileged event, and LiveKit tokens are minted with server-derived room names, server-derived identity, a 15-minute TTL, and no `roomAdmin`/`roomCreate`/`recorder` grants. Not a single client-controlled value reaches a LiveKit grant.

Area 7 is where the repository is weakest. There are no security headers anywhere in the monorepo — a grep for helmet, Content-Security-Policy, X-Frame-Options, Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy and Permissions-Policy across every file returns zero matches. `next.config.ts` has no `headers()` block, the backend registers no helmet middleware, and the Nginx edge config adds no headers. Separately, the full OpenAPI specification and the Scalar documentation UI are mounted as unauthenticated Express routes and reach the public internet through the Next.js `/api/*` rewrite — as does the Prometheus metrics endpoint.

### Top 5 risks in this phase

1. **API-01** — Zero security headers repo-wide: no CSP, no HSTS, no anti-framing, no MIME-sniffing protection.
2. **API-02** — `/api/v1/docs` and `/api/v1/spec.json` are publicly reachable and enumerate every endpoint and schema.
3. **API-03** — `/api/v1/metrics` is `@AllowAnonymous()` and publicly reachable through the same rewrite.
4. **API-04** — CORS origins are parsed with no empty/wildcard rejection and an empty/misconfigured env silently produces a broken or permissive allowlist.
5. **API-05** — The Next.js proxy MFA gate fails open, and its allowlist is prefix-based (`startsWith`).

**External dependency / residual risk (non-blocking):** TLS termination, HSTS at the load balancer, and any CloudFront/ALB header injection are not expressed in this repository. The absence of headers in the repo is still in scope and blocking, because `next.config.ts` is the correct place to add most of them.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| API-01 | High | 7 | `next.config.ts:16-85`; `bootstrap.ts:235-268`; `staging-edge.conf:18-51` | No CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy or Permissions-Policy anywhere | Add a `headers()` block in `next.config.ts`; add helmet to the backend | High |
| API-02 | High | 7 | `swagger.config.ts:48-62, 67-80`; `bootstrap.ts:259` | OpenAPI spec + Scalar UI mounted unauthenticated; reachable publicly via the Next `/api/*` rewrite | Skip `setupSwagger` when `NODE_ENV === "production"`, or gate behind an admin guard | High |
| API-03 | High | 7 | `metrics.controller.ts:7-17`; `app.module.ts:49` | `/api/v1/metrics` is `@AllowAnonymous()` with no IP restriction; publicly reachable | Bind metrics to an internal port, or require a bearer token | High |
| API-04 | Medium | 7 | `app.config.ts:34-48`; `env.config.ts:14`; `events.gateway.ts:74` | `CORS_ORIGINS` split with no empty/wildcard rejection; a stray `,` yields an `""` origin entry | Validate and filter the parsed list; reject `*` when `credentials: true` | High |
| API-05 | Medium | 7 | `proxy-app-gates.ts:15-29, 109-136` | MFA gate fails open on backend error; `isAllowedPath` uses `startsWith` prefixes | Acceptable only because the server guard is authoritative — but AUTH-03 weakened that; tighten to exact matches | High |
| API-06 | Medium | 7 | `health.service.ts:15-23`; `health.controller.ts:15-39` | `/health` returns version, uptime and environment unauthenticated | Return `{status}` only on the public probe | High |
| API-07 | Medium | 7 | `http-exception.filter.ts:41-55` | `details` echoes arbitrary non-standard keys from the thrown exception response | Whitelist the keys returned in `details` in production | Medium |
| API-08 | Medium | 7 | `next.config.ts:29-36`; `staging-edge.conf:37-44` | Next rewrites `/api/:path*` to the backend wholesale, exposing every internal route | Deny `/api/v1/metrics`, `/api/v1/docs`, `/api/v1/spec.json`, `/api/v1/internal/*` at the edge | High |
| API-09 | Low | 7 | `app.config.ts:39-45` | `X-Qlegal-Document-Password` is a CORS-exposed response header carrying a document password | Deliver the password out-of-band; drop it from `exposedHeaders` | High |
| API-10 | Low | 7 | legal-templates editor components (14 files) | Legal-document drafts (names, addresses, financial terms) persisted to localStorage with no expiry or clear-on-logout | Move drafts to the existing server-side draft API; clear on sign-out | High |
| API-11 | Low | 7 | `internal-ai-resolve.controller.ts:17-29` | `/api/v1/internal/ai/resolve-download` is internal-only by convention; only a shared token protects it | Add an edge deny rule for `/api/v1/internal/*` | Medium |
| RT-01 | Low | 14 | `events.gateway.ts:96-99, 233-238` | `activeRecordingNotices` is an in-process Map; with multiple replicas, replay-on-join is inconsistent | Store in Redis alongside the Socket.IO adapter | High |
| RT-02 | Low | 14 | `livekit-token.service.ts:28-30, 68-87` | `LOAD_TEST_MODE=true` returns a deterministic mock token, bypassing real minting | `assertSafeTestEnvironment` guards this; add an explicit `NODE_ENV !== "production"` assertion | High |
| RT-03 | Info | 14 | `ws-client.ts:141-149` | WS lifecycle logging is dev-gated; no token or payload is logged | No action | High |

---

## 3. Detailed findings

### API-01 — No security headers anywhere in the repository · High

A grep for helmet, Content-Security-Policy, X-Frame-Options, Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy and Permissions-Policy across the entire monorepo returns zero matches. Confirmed absent at all three possible locations: `next.config.ts`, backend bootstrap, and Nginx edge config.

**Attack scenario.** With no frame-ancestors/X-Frame-Options, an attacker frames the notarisation lobby or QuickSign signing page and overlays it (clickjacking). With no CSP, any HTML-injection or compromised third-party script executes with full access to the session cookie's origin. Missing nosniff compounds FILE-03.

**Fix.** Add a `headers()` block in `next.config.ts` (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy with camera/microphone self for LiveKit). Add helmet to the backend.

### API-02 — API documentation and full OpenAPI spec are publicly exposed · High

`setupSwagger` is called unconditionally during bootstrap and registers two raw Express routes per version, outside Nest's guard pipeline. The document folds in the complete Better Auth surface including `/sign-in/email`, `/change-password`, `/reset-password/{token}`, `/revoke-sessions`, `/delete-user`. Reachable via the Next `/api/*` rewrite.

**Attack scenario.** One unauthenticated GET returns a complete machine-readable map of every path, schema and enum — turning black-box reconnaissance for every other finding into a single request. Directly enables PAY-01 and PAY-02 by publishing the exact shape of `tokens.getPurchaseStatus` including the `tlpeTransactionId` field.

**Fix.** `if (env.NODE_ENV !== "production") await setupSwagger(app)`.

### API-03 — Prometheus metrics endpoint is public · High

`/api/v1/metrics` is `@AllowAnonymous()` with no IP restriction. Reachable through the public Next rewrite. Reveals operational telemetry, customer volume, deployment timing, and confirms whether probes against admin/payment routes are reaching the application.

**Fix.** Require a scrape token, or bind to an internal listener, plus an edge deny rule.

### Remaining Medium/Low (summary)

- **API-04–API-08:** CORS parsing without validation; proxy MFA gate fails open with prefix matching (compounds AUTH-03); health leaks version/uptime; error filter echoes arbitrary detail keys; blanket `/api/*` rewrite is the reachability mechanism for API-02/03/11.
- **API-09–API-11:** Document password in CORS-exposed header; legal-template drafts in localStorage; internal AI route only protected by shared token.
- **RT-01–RT-03:** Per-process recording-notice cache; load-test mock token path; WS lifecycle logging is clean.

---

## 4. Positive assurance — what was verified as correct

### Area 14 — WebSockets, LiveKit & Real-time (cleanest area)

| # | Control | Evidence |
|---|---------|----------|
| A1 | Socket authentication is server-side from handshake cookies | Never a client-sent identifier |
| A2 | Every privileged event re-authorises, not just the connection | join-session, join-dm, dm:typing, recording notices |
| A3 | Room membership is derived from the database, not from the payload | Arbitrary roomId receives `session_forbidden` |
| A4 | All socket payloads are Zod-validated before use | |
| A5 | Gateway CORS uses the env allowlist with credentials | Not a wildcard |
| A6 | LiveKit grants contain no client-controlled value | No roomAdmin, no roomCreate, no recorder |
| A7 | Room name and identity are server-derived | `qlegal-apt-${appointmentId}`; identity is userId from session |
| A8 | LiveKit tokens are short-lived | TTL 15 m |
| A9 | Token minting is gated behind the full lobby check | Status, KYC, government-ID, liveness, location |
| A10 | Guest join is a separate, strictly-scoped path | |
| A11 | Guest invite tokens are hash-compared in constant time with expiry | |
| A12 | Guest invite minting is restricted to the assigned ENP during an active session | |
| A13 | Session chat access is membership-checked | Including guest table |
| A14 | Recording cannot be started or stopped arbitrarily | Conditional UPDATE; mid-session stop disabled |
| A15 | Egress writes to a server-computed key with a sanitised room segment | |
| A16 | LiveKit API secret never leaves the server | Only minted JWTs returned |
| A17 | LiveKit webhooks are verified by the SDK receiver | |
| A18 | WS client embeds no secret | Relies on `withCredentials: true` cookies |
| A19 | Client-side room re-join after reconnect goes through the same authorised join-session event | |

### Area 7 — API & Transport

| # | Control | Evidence |
|---|---------|----------|
| A20 | CORS is an explicit allowlist with credentials | Never a wildcard or reflected origin |
| A21 | No stack traces or driver errors reach clients | |
| A22 | Readiness does not leak database internals | |
| A23 | No tokens or auth state in browser storage | Session is entirely HttpOnly-cookie based |
| A24 | Exactly one server action exists | (Later corrected by SEC-03 — it is an unauthenticated password oracle) |
| A25 | Only one custom route handler exists | Serves a static constant |
| A26 | Service worker takes no attacker-controlled navigation target | |
| A27 | Next proxy hardens router data responses | Vary + no-store |
| A28 | Proxy fails safe on its own errors | |
| A29 | Proxy matcher excludes only static assets | All application routes covered |
| A30 | Same-origin architecture avoids cross-origin cookie exposure | |

---

## 5. Open questions carried into later phases

- **Phase 6:** Full Nginx review (TLS, server_tokens, timeouts, client_max_body_size, deny rules). `NEXT_PUBLIC_WS_ORIGIN` as Docker build-arg. Stricter CORS/trustedOrigins env validation.
- **Phase 7 consolidation:** API-02/03/11 share one reachability root cause (blanket `/api/*` rewrite + INFRA-01). API-05 compounds AUTH-03. API-01's missing nosniff compounds FILE-03. API-04 merges with Phase 1 BETTER_AUTH_TRUSTED_ORIGINS note.

---

**Phase 5 complete.** No files were created or modified. Awaiting your review before starting Phase 6.
