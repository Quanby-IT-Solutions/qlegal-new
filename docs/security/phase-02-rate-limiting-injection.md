# Phase 2 — Intermediate Findings: Rate Limiting, Abuse Prevention & Input Validation/Injection

**Scope:** Audit Areas 3 & 4. Read-only. No files were modified.

---

## 1. Executive summary (Phase 2 scope only)

**Provisional verdict for Areas 3–4: NO-GO on Area 3; Area 4 is broadly healthy.**

Area 4 is the strongest area audited so far. There is no SQL injection, no XSS, no path traversal, no command injection, and no template injection reachable in the current code, and several defences (DOCX zip-bomb guards, filename sanitisation, execFile with argument arrays) are implemented deliberately and correctly. The one real Area 4 concern is a latent `sql.raw` string-interpolation pattern that is currently held safe only by a Zod enum sitting in a different package.

Area 3 is the problem. A competent sliding-window limiter exists but is applied to only six call sites across the entire API, and its two keying strategies are both defeatable: IP-keyed limits accept a client-supplied `X-Forwarded-For`, and every limit degrades to per-process memory when Redis is unavailable. Most importantly, the authentication surface has no application-level rate limit at all — which converts Phase 1's AUTH-04 (no OTP lockout) from a slow attack into a fast one.

### Top 5 risks in this phase

1. **RL-01** — No rate limit on the Better Auth mount: sign-in, sign-up, and OAuth callbacks are unthrottled by this repo's code.
2. **RL-02** — `getClientIp` trusts the first `X-Forwarded-For` value; every IP-keyed limit (chatbot, document verification) is bypassed with one header.
3. **RL-03** — OTP verify endpoints have no limiter, compounding the missing attempt counter from AUTH-04.
4. **RL-04** — The limiter fails open on Redis error and falls back to per-replica memory, multiplying every effective limit by the replica count.
5. **INJ-01** — `sql.raw` with hand-rolled quote escaping in the public notary directory search.

**External dependency / residual risk (non-blocking, no severity):** Better Auth ships a built-in rate limiter that defaults to enabled in production (~100 req/min/IP). It is not configured anywhere in this repo, so its presence, storage backend, and per-path rules are library defaults rather than a decision the team has made. Because it is library behaviour rather than repo configuration, it is not treated as a mitigating control — but the fix for RL-01 is in-repo (add an explicit `rateLimit` block to `packages/auth/src/config.ts`), so RL-01 stays in scope and blocking.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| RL-01 | High | 3 | `packages/auth/src/config.ts:352-472`; `auth.config.ts:22-36` | No `rateLimit` config on Better Auth; the versioned auth mount adds none | Add explicit `rateLimit` block with per-path rules for `/sign-in/email`, `/sign-up/email` | High |
| RL-02 | High | 3 | `client-ip.ts:4-13`; `bootstrap.ts:262-265` | First `X-Forwarded-For` entry trusted unconditionally; `trust proxy: true` | Take the last untrusted hop, or use `req.ip` with a bounded trust-proxy hop count | High |
| RL-03 | High | 3 | `email-mfa.controller.ts:62-68`; `email-verification.controller.ts:38-47` | OTP verify has no rate limit (only resend is throttled, in-service) | Add `SlidingWindowRateLimitService` keyed on userId+sessionId, 5/15 min | High |
| RL-04 | High | 3 | `sliding-window-rate-limit.service.ts:40-59` | Redis failure silently falls back to per-process memory; limits multiply by replica count and reset on deploy | Fail closed for auth-class limits; keep fail-open only for cost limits | High |
| RL-05 | Medium | 3 | `tickets.controller.ts:28-34`; `sales-leads.controller.ts:14-20` | Anonymous `ticket.submit` / `salesLead.submit` with no limiter | Add IP+email keyed limit, 5/hour | High |
| RL-06 | Medium | 3 | `sessions.controller.ts:177-184`; `sessions.service.ts:889-960` | `inviteSessionGuest` sends mail to an arbitrary `recipientEmail`, unthrottled | Limit invites per ENP per hour; cap invites per appointment | High |
| RL-07 | Medium | 3 | `events.gateway.ts:137-315` | No per-socket event throttle; `join-session` / `dm:typing` each run 1-3 DB queries | Add a per-socket token bucket in `handleConnection` | High |
| RL-08 | Medium | 3 | `staging-edge.conf:18-51` | No `limit_req`/`limit_conn` zones; no `client_max_body_size` (default 1 MB) conflicting with 4 GB multer cap | Add `limit_req_zone`; set `client_max_body_size` to match the upload ceiling | High |
| RL-09 | Medium | 3 | onboarding / hyperverge | KYC transaction start is authenticated but unthrottled — per-verification provider cost | Add per-user limit, e.g. 5/hour | Medium |
| RL-10 | Low | 3 | `sliding-window-rate-limit.service.ts:35, :87` | In-memory hits Map never evicts stale keys; ZSET member uses `Math.random()` | Periodic prune; use `randomUUID()` for the member | High |
| INJ-01 | Medium | 4 | `appointments.service.ts:592-603` | `sql.raw` with manual `replace(/'/g,"''")` on `notarizationType`/`sessionMode` | Use parameterised `sql` with `${}` placeholders — no `sql.raw` | High |
| INJ-02 | Medium | 4 | `tickets.schema.ts:18`; `sub-orgs.schema.ts:37`; `appointments.schema.ts:572` | Unbounded `z.string()` on concern, description, directory city | Add `.max()` to each | High |
| INJ-03 | Medium | 4 | legal-templates / onboarding / contract-ai schemas | `z.record(z.string(), z.unknown())` — unbounded key count, depth, and value size | Constrain value type to `z.string().max(...)`; cap key count | High |
| INJ-04 | Low | 4 | `auth-profile.service.ts:227-239` | `ALTER TABLE … ADD COLUMN IF NOT EXISTS` executed on the request path | Move to a migration; delete the runtime DDL | High |
| INJ-05 | Low | 4 | `decrypt-doconchain-pdf.ts:98` | Document password passed as a CLI argument — visible in the process table | Use `@file` password input or stdin | Medium |
| INJ-06 | Low | 4 | `location-verification.schema.ts:74` | `.passthrough()` on a third-party geo payload persisted verbatim | Replace with an explicit allowlist of fields | High |
| INJ-07 | Info | 4 | `bootstrap.ts:105-138` | `execSync` with template-literal port — dev-only, value is a validated integer | Prefer `execFileSync` with an argument array | High |

---

## 3. Detailed findings

### RL-01 — Authentication endpoints have no rate limit in application code · High

The Better Auth instance is constructed in `packages/auth/src/config.ts:352-472`. The configuration object sets database, basePath, secret, databaseHooks, emailAndPassword, socialProviders, trustedOrigins, onAPIError, session, advanced, and plugins. There is no `rateLimit` key. The mount that exposes it adds nothing either:

```ts
// apps/backend/src/config/auth.config.ts:22-36
function createAuthMiddleware(versionedAuthPaths: string[]) {
  const handler = toNodeHandler(getAuth())
  return (req, res, next) => {
    const matchedPath = versionedAuthPaths.find(path => url.startsWith(path))
    if (matchedPath) {
      req.url = url.replace(matchedPath, AUTH_BASE_PATH)
      return handler(req, res) // ← no limiter, no guard
    }
    next()
  }
}
```

This middleware is registered on the raw Express instance at `bootstrap.ts:256`, before Nest's guard pipeline, so `MaintenanceGuard` and `EmailVerifiedGuard` never see these requests either — and `SessionContextMiddleware` deliberately skips `/auth/` paths (`session-context.middleware.ts:15`).

**Attack scenario.** An attacker takes a credential-stuffing list and posts to `/api/v1/auth/sign-in/email` at whatever rate the network allows. Nothing in this repository counts, delays, or locks out attempts, and nothing records failures per account. Combined with AUTH-04 (no OTP attempt counter) and AUTH-05 (weak cookie flags), a single valid credential yields a full 7-day session.

**Fix.** Configure it explicitly:

```ts
// packages/auth/src/config.ts — inside betterAuth({ ... })
rateLimit: {
  enabled: true,
  window: 60,
  max: 60,
  storage: "database",
  customRules: {
    "/sign-in/email": { window: 300, max: 5 },
    "/sign-up/email": { window: 3600, max: 3 },
    "/forget-password": { window: 3600, max: 3 },
    "/reset-password": { window: 3600, max: 5 },
  },
},
```

### RL-02 — Client IP is attacker-controlled, defeating every IP-keyed limit · High

```ts
// apps/backend/src/common/http/client-ip.ts:4-13
export function getClientIp(req: Request): string {
  const xff = req.headers["x-forwarded-for"]
  if (typeof xff === "string") {
    const first = xff.split(",")[0]?.trim()
    if (first) return first // ← leftmost = whatever the client sent
  }
  return req.socket?.remoteAddress ?? "unknown"
}
```

The leftmost `X-Forwarded-For` entry is by definition the value the client supplied. The checked-in edge config uses `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` which appends the peer address rather than replacing it. `bootstrap.ts:265` sets `trust proxy` to `true` (unbounded).

**Attack scenario.** The attacker sends each chatbot request with a fresh `X-Forwarded-For: 10.0.0.<n>`. Both the 8-per-5-minutes burst tier and the 50-per-day tier key on a different Redis entry every time, so neither ever trips. Because `chatbot.chat` is `@AllowAnonymous()` and calls OpenAI embeddings plus a completion per message, this is an unauthenticated, unbounded spend on the platform's OpenAI account.

**Fix.** Derive the client IP from the right-hand side of the chain, counting only hops you actually operate, and replace `trust proxy: true` with `trust proxy: 1`.

### RL-03 — OTP verification is unthrottled · High

`emailMfa.verifyOtp` and `emailVerification.verifyOtp` call straight into their services with no limiter. Contrast the resend paths, which do throttle in-service. This is the transport-layer half of Phase 1's AUTH-04; together they mean a 6-digit code with a 5-minute TTL has neither an attempt counter nor a request ceiling.

**Fix.** Both controls are needed — the counter from AUTH-04 plus a transport limit:

```ts
await this.rateLimit.check(`mfa-verify:${userId}:${sessionId}`, {
  limit: 5, windowMs: 15 * 60_000,
  message: "Too many verification attempts. Request a new code.",
})
```

### RL-04 — The limiter fails open and degrades to per-replica counters · High

```ts
// sliding-window-rate-limit.service.ts:40-59
async check(key: string, params: SlidingWindowRateLimitParams): Promise<void> {
  const client = this.redis.getClient()
  if (client) {
    try { await this.checkRedis(client, key, params); return }
    catch (error) {
      if (error instanceof ORPCError) throw error
      // ← falls through
    }
  }
  this.checkMemory(key, params) // per-process Map
}
```

When Redis is unavailable or throws, the same fallback applies silently after a single warning. With N replicas the effective limit is N × the configured limit, and it resets on every deploy.

**Fix.** Split the policy by class — auth/OTP limits must not degrade to per-process counting (`failClosed: true`).

### INJ-01 — `sql.raw` with hand-rolled escaping in directory search · Medium

```ts
// appointments.service.ts:592-603
if (input.notarizationType) {
  const t = input.notarizationType.replace(/'/g, "''")
  extra.push(sql.raw(
    `(cardinality(enp_profiles.directory_specializations) = 0 OR enp_profiles.directory_specializations @> ARRAY['${t}']::text[])`
  ))
}
```

These are the only two `sql.raw` call sites in the repository. Not currently exploitable because both inputs are enum-constrained upstream by Zod. The risk is structural: the safety property lives in a different package from the sink.

**Fix.** Parameterise with `${}` placeholders — no `sql.raw`.

### Remaining Medium/Low findings (summary)

- **RL-05–RL-09:** Anonymous ticket/sales-lead submission unbounded; inviteSessionGuest is a spam-relay primitive; no per-socket event budget; KYC start unthrottled; nginx missing limit_req and client_max_body_size.
- **INJ-02/INJ-03:** Unbounded strings and `z.record(..., z.unknown())` on several contracts.
- **INJ-04–INJ-07:** Runtime DDL on request path; password as CLI argument; `.passthrough()` on geo payload; dev-only `execSync`.

### Recommended limits per endpoint class

| Class | Key | Limit | Fail mode |
|-------|-----|-------|-----------|
| Sign-in / sign-up | IP + email | 5 / 5 min, 3 / hour | closed |
| OTP verify | userId + sessionId | 5 / 15 min | closed |
| OTP resend | userId | 3 / 15 min | closed |
| Payment intent create | userId | 10 / hour | closed |
| File upload | userId | 60 / hour (present) | open |
| Booking create | userId | 20 / hour | open |
| Public search / verify | IP (after RL-02 fix) | 20 / min (present) | open |
| Anonymous submit | IP + email | 5 / hour | open |
| AI / chatbot | userId, IP | 60 / hour (present) | open |
| WS events | socket id | 30 / 10 s | closed |

---

## 4. Positive assurance — what was verified as correct

| # | Control | Evidence |
|---|---------|----------|
| A1 | No SQL injection | All ~25 tagged-sql sites interpolate via `${}` (Drizzle-parameterised). Only the two `sql.raw` sites in INJ-01 deviate |
| A2 | Body size is bounded | Express 100 KB default; multer caps per-file at 4 GB (sessions) / 20 MB (verify) |
| A3 | Per-bucket upload validation | Server-side MIME allowlists, purpose↔bucket binding, per-bucket size caps in `file-buckets.ts` |
| A4 | Pagination is capped | `.max(100)` / `.max(200)` across wallet, tokens, messages, compliance schemas |
| A5 | No XSS sink reachable by user content | Only four `dangerouslySetInnerHTML` uses, all developer-controlled |
| A6 | WebSocket authorization is correct | Session from handshake cookies; every privileged event re-checks membership; payloads Zod-parsed |
| A7 | No command injection | Both production `child_process` users pass argument arrays to `execFile` |
| A8 | No template injection | Docxtemplater constructed without parser; values key-filtered before render |
| A9 | Zip-bomb defences are explicit | Archive bytes, entry count, XML part count, per-part and total uncompressed size all checked |
| A10 | No path traversal | `safeOriginalFileName` / `safePathSegment` sanitise thoroughly; multer writes to `randomUUID()` names |
| A11 | No SSRF | No endpoint fetches a user-supplied URL; LMS base URL host-allowlisted |
| A12 | AI-service callback URL is server-minted | Token is one-time and consumed; both directions require `X-Internal-Token` |
| A13 | Redis limiter algorithm is sound | Single atomic Lua script with no check-then-act race |
| A14 | Where limits exist, they are keyed correctly | File uploads, meeting documents, contract-ai, contract-copilot, registry SC bulk sync all key on userId |

---

## 5. Open questions carried into later phases

- **Phase 3 (FILE-/PII-):** MIME validation is by declared type only — no magic-byte sniffing. Confirm the 4 GB session-recording ceiling is genuinely reachable given RL-08's 1 MB nginx default.
- **Phase 4 (PAY-):** payment-intent creation has no rate limit; check against the amount-tampering analysis.
- **Phase 5 (API-/RT-):** gateway CORS vs untrimmed `BETTER_AUTH_TRUSTED_ORIGINS` split; events.gateway per-event throttling overlaps real-time review.
- **Phase 6 (SEC-/INFRA-):** full Nginx pass; `skipValidation: !!process.env.CI`; `DOCONCHAIN_LOG_SENSITIVE`.
- **Cross-phase:** RL-03 and AUTH-04 describe the same weakness from opposite ends — Phase 7 should merge them.

---

**Phase 2 complete.** No files were created or modified. Awaiting your review before starting Phase 3.
