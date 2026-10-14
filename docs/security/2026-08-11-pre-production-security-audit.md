---
title: QLegal Monorepo — Pre-Production Security Audit
date: 2026-08-11
verdict: NO-GO
totals:
  findings: 78
  critical: 2
  high: 20
  medium: 33
  low: 18
  info: 5
scope: Source code, configuration, Dockerfiles, Nginx configs, CI workflows and dependency manifests inside the monorepo only. Cloud/IAM/S3/ECS settings, runtime-injected secrets, and third-party service behaviour are residual risk only.
method: Read-only inspection. No repository files were created, modified or deleted during the audit.
---

# QLegal Monorepo — Pre-Production Security Audit

**Consolidated Report (Phases 1–7, all 14 areas)**

**Method:** Read-only inspection of source, config, Dockerfiles, Nginx config, CI workflows and dependency manifests inside the monorepo. No files were created, modified or deleted. All Critical/High citations were re-read and re-verified during consolidation.

**Totals:** 78 findings — 2 Critical, 20 High, 33 Medium, 18 Low, 5 Info.

---

## 1. Executive Summary

**Production go/no-go: NO-GO**

The platform must not ship in its current state. The blocking set is not a long tail of hardening gaps — it is a small number of concrete, exploitable defects in exactly the places that matter most for a notarisation platform: authentication, payment settlement, file serving, and network exposure. Every blocking item is fixable by changing files inside this repository.

Two findings are individually sufficient to block release:

- **PAY-01** is a directly exploitable financial vulnerability. `tokens.getPurchaseStatus` accepts a client-supplied `tlpeTransactionId` and `resolveTlpeSyncTransactionIds` gives that hint precedence over the intent's own stored gateway id (`tlpe-sync-transaction-ids.ts:69-75`). Nothing downstream checks that the remote transaction belongs to this intent. One genuine ₱30 payment settles an unlimited number of ₱49,980 token purchases. The proof that this is a defect rather than a design choice is in the same codebase: the HitPay sync path performs exactly the missing reference and amount checks (`appointments.service.ts:3511-3522`).

- **AUTH-01** is an unconditional production backdoor. `DevAdminBootstrapService.onModuleInit` (`dev-admin-bootstrap.service.ts:48-93`) has no environment guard of any kind. On every boot, in every environment, it creates `superadmin@qlegal.local` with a committed default password and re-asserts `platformRole: "super_admin"`. Revoking the role in the database is undone at the next deploy.

Beyond these, the audit found a systemic pattern: several security controls exist in the schema or in helper code but are never actually enforced at the point of use. `virusScanStatus` is written on every upload and read by nothing (**FILE-01**). A correct redirect validator sits three lines above two unvalidated redirects (**AUTH-09**). A rigorous ownership predicate sits beside four sibling methods that skip it (**FILE-02**). These are the findings most likely to be missed in review, because the control appears present.

### Top 5 Risks

| # | ID | Risk |
|---|----|------|
| 1 | **PAY-01** | Client-supplied gateway transaction id settles arbitrary payment intents — unlimited free tokens and unpaid notarisation sessions from a single real ₱30 payment. |
| 2 | **AUTH-01** | Committed super_admin credentials auto-provisioned on every production boot; full access to KYC records, payments, and DocOnChain credentials. |
| 3 | **INFRA-01** | Backend published on `0.0.0.0:3000` in staging and production compose, bypassing the Nginx edge — this is the reachability path that makes the public OpenAPI spec (API-02), public metrics (API-03) and X-Forwarded-For spoofing (RL-02) exploitable from the internet. |
| 4 | **FILE-01 + FILE-02** | Uploaded documents are served with malware-scan status never checked, through methods that skip the ownership predicate — a client can deliver a malicious PDF straight into a notary's review queue. |
| 5 | **AUTH-02 + AUTH-03 + AUTH-04** | MFA is defeatable three independent ways: an admin-only endpoint that marks a session verified with no OTP, a query-string substring that skips the global guard, and 6-digit OTPs with no attempt lockout and no rate limit. |

### What is genuinely strong

This is not a weak codebase. Area 4 (Injection) and Area 14 (WebSockets/LiveKit) are effectively clean. There is no SQL injection, no XSS, no path traversal, no command injection and no template injection reachable in the current code. LiveKit tokens carry no client-controlled grant field, have a 15-minute TTL, and omit `roomAdmin`/`recorder` entirely. The Socket.IO gateway re-authorises on every privileged event. The compliance access log is a genuine hash-chained, append-only structure with no mutation endpoint. Ledger idempotency is enforced by four database unique indexes rather than by application code alone.

### External dependencies / residual risks (non-blocking)

These are outside this repository and are recorded for completeness only:

- Cloud-side controls: S3 bucket policies, SSE-S3/KMS encryption-at-rest, IAM policies, ALB listener rules, TLS termination and HSTS at the load balancer, WAF rules.
- Runtime-injected secrets: the actual values behind `${DATABASE_URL}`, `${BETTER_AUTH_SECRET}`, `${TLPE_SECRET}` etc., supplied from SSM Parameter Store and the VPS host environment.
- Third-party service behaviour: TLPE `/sync` and `/report` semantics, Hyperverge callback delivery guarantees and their at-rest handling of KYC selfies (this repo never persists them — `hyperverge_transactions.selfieFileId` has no writer), DocOnChain and LiveKit provider-side implementation.
- Better Auth's built-in rate limiter: enabled by library default in production but not configured anywhere in this repo. RL-01 remains blocking because the fix (an explicit `rateLimit` block in `packages/auth/src/config.ts`) is in-repo.
- Deployment scripts: `/root/deploy-staging.sh` and `/root/deploy-prod.sh` live on the VPS and are unauditable here.
- **Not completed in this audit:** `pnpm audit` and `pip-audit` were not run (read-only constraint). A live advisory scan remains outstanding.

---

## 2. Findings Table

Sorted by severity, then area.

### Critical

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| PAY-01 | Critical | 8 | `tlpe-sync-transaction-ids.ts:69-75`; `tokens.service.ts:1485-1536` | Client-supplied `tlpeTransactionId` overrides stored gateway id; no reference/amount/reuse check before crediting | Hint may confirm, never override; verify merchant ref + amount as HitPay does; unique index on settled `external_id` | High |
| AUTH-01 | Critical | 1 | `dev-admin-bootstrap.service.ts:48-93`; `dev-admin.constants.ts:2-9`; `app.module.ts:48` | Committed operator credentials created and force-promoted to super_admin on every boot; no `NODE_ENV` guard | Gate BootstrapModule providers/controllers on `NODE_ENV !== "production"`; delete committed passwords | High |

### High

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| AUTH-02 | High | 1 | `email-mfa.service.ts:214-234`; `email-mfa.http.controller.ts:11-20` | `POST /email/mfa/admin-session/verify` sets `mfaVerifiedAt` with no OTP, for admin/super_admin | Remove endpoint or require a verified OTP first | High |
| AUTH-03 | High | 1,2 | `session-context.middleware.ts:15`; `email-verified.guard.ts:41-42` | `url.includes("/auth/")` matches query string → session context skipped → guard fails open | Match parsed pathname; make guard fail closed | Medium |
| AUTH-04 | High | 1 | `email-mfa.service.ts:236-290`; `email-verification.service.ts:145-197` | No attempt counter or lockout on 6-digit OTP (merged with RL-03) | Add `attemptCount` cap of 5 + `SlidingWindowRateLimitService` on verify | High |
| AUTH-05 | High | 1 | `packages/auth/src/config.ts:319-326, 349-350, 175` | `useSecureCookies` false in production when `BETTER_AUTH_URL` unset and Google OAuth disabled | Derive from `NODE_ENV`; make production URL assertion unconditional | High |
| AUTH-06 | High | 2 | `tickets.controller.ts:14-26`; `tickets.service.ts:14-24` | `ticket.list`/`get` return all tickets (name, email, free-text concern) to any authenticated user | Add `@UseGuards(QlegalSessionGuard, RoleGuard)` + `@Roles("admin","super_admin")` | High |
| AUTH-07 | High | 1 | `packages/auth/src/config.ts:369-387, 414` | `emailVerified: true` forced in both create hooks; email ownership never proven | Remove forced flag; `requireEmailVerification: true` | High |
| RL-01 | High | 3 | `packages/auth/src/config.ts:352-472`; `auth.config.ts:22-36` | No `rateLimit` config on Better Auth; versioned mount adds none | Add explicit `rateLimit` block with per-path rules | High |
| RL-02 | High | 3 | `client-ip.ts:4-13`; `bootstrap.ts:265` | Leftmost `X-Forwarded-For` trusted; `trust proxy: true` unbounded | Take right-hand hop; `trust proxy: 1` | High |
| RL-04 | High | 3 | `sliding-window-rate-limit.service.ts:40-59` | Redis failure silently falls back to per-process memory | Add `failClosed` for auth-class limits | High |
| FILE-01 | High | 5 | `files.service.ts:189`; `schema.ts:320-324` | `virusScanStatus` written as `"pending"`, never read on any serve path | Gate `getActiveRecordForUser`/`ForTenant` on `clean`/`skipped`; add scan worker | High |
| FILE-02 | High | 5 | `files.service.ts:633-649, 674-684, 795-802, 804-818` | Four `…ById` methods skip the ownership predicate entirely | Require a `TrustedInternalCaller` marker or rename `…Unchecked` + lint rule | High |
| PAY-02 | High | 8 | `payments.schema.ts:84-89`; `payments.service.ts:65-83` | `payment.create` persists client-supplied amount, purpose, description | Server-compute from a priced entity; drop fields from input schema | High |
| PAY-03 | High | 8,13 | `tokens.service.ts:1807-1823, 637-649`; `wallet.service.ts:1283-1294, 1237-1248` | Read-modify-write balance updates with no row lock (merged with LOGIC-02, LOGIC-03) | Atomic SQL decrement with `WHERE … >= n`, or `.for("update")` | High |
| PAY-04 | High | 8 | `appointments.service.ts:3544-3552`; `appointments.schema.ts:463` | Same unverified `transactionIdHint` on the meeting-session settlement path | Same fix as PAY-01 | High |
| API-01 | High | 7 | `next.config.ts:16-85`; `bootstrap.ts:235-268`; `staging-edge.conf:18-51` | Zero security headers anywhere in the repo | Add `headers()` in `next.config.ts`; add helmet to backend | High |
| API-02 | High | 7 | `swagger.config.ts:53-59, 67-80`; `bootstrap.ts:259` | OpenAPI spec + Scalar UI unauthenticated, includes full Better Auth surface | Skip `setupSwagger` when `NODE_ENV === "production"` | High |
| API-03 | High | 7 | `metrics.controller.ts:7-17`; `app.module.ts:49` | `/api/v1/metrics` `@AllowAnonymous()`, publicly reachable | Internal listener or scrape token + edge deny | High |
| SEC-01 | High | 6 | `env.config.ts:48`; `packages/auth/src/config.ts:23`; `.env.example:27` | `BETTER_AUTH_SECRET: z.string()` no `.min()`; example ships a usable weak default | `.min(32)` + placeholder-rejection refine; blank the example | High |
| DEP-01 | High | 11 | `package.json:34-35` | `postinstall` → `pnpm dlx sherif@latest` executes unpinned remote code on every install | Pin version; move out of postinstall to an explicit CI step | High |
| INFRA-01 | High | 12 | `docker-compose.production.yml:68-69`; `docker-compose.staging.yml:73-74` | Backend published to `0.0.0.0`, bypassing the Nginx edge | Replace `ports:` with `expose:` only | High |

### Medium

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| AUTH-08 | Medium | 2 | `admin.controller.ts:17, 92-101`; `admin.service.ts:355-371` | admin can promote self/anyone to super_admin | Add `@Roles("super_admin")` override; reject self-targeting | High |
| AUTH-09 | Medium | 1 | `appointments/liveness/callback/page.tsx:39, 69-80` | Open redirect — `location.href = redirectUrl` unvalidated | Route both branches through `safeLobbyRedirect` | High |
| AUTH-10 | Medium | 1 | `admin.service.ts:1380`; `doconchain-invite.service.ts:87-99` | DocOnChain invite token plaintext at rest, no expiry, no single-use | Hash at rest, add `expiresAt`/`consumedAt`, `timingSafeEqual` | High |
| AUTH-11 | Medium | 1 | `packages/auth/src/config.ts:437-442` | No configured session revocation on password change | Set the option explicitly | Medium |
| RL-05 | Medium | 3 | `tickets.controller.ts:28-34`; `sales-leads.controller.ts:14-20` | Anonymous submit endpoints unthrottled | IP+email limit, 5/hour | High |
| RL-06 | Medium | 3 | `sessions.controller.ts:177-184`; `sessions.service.ts:889-960` | `inviteSessionGuest` mails arbitrary recipients, unthrottled | Per-ENP hourly cap; per-appointment invite ceiling | High |
| RL-07 | Medium | 3 | `events.gateway.ts:137-315` | No per-socket event throttle | Per-socket token bucket | High |
| RL-08 | Medium | 3,12 | `staging-edge.conf:18-51` | No `limit_req`/`limit_conn`; no `client_max_body_size` | See INFRA-04 | High |
| RL-09 | Medium | 3 | onboarding / hyperverge | KYC transaction start unthrottled | Per-user limit, 5/hour | Medium |
| INJ-01 | Medium | 4 | `appointments.service.ts:592-603` | `sql.raw` with manual quote escaping | Parameterise with `sql` template placeholders | High |
| INJ-02 | Medium | 4 | tickets/sub-orgs/appointments schemas | Unbounded `z.string()` on concern, description, city | Add `.max()` | High |
| INJ-03 | Medium | 4 | legal-templates / onboarding / contract-ai schemas | `z.record(z.string(), z.unknown())` unbounded | Constrain value type; cap key count | High |
| FILE-03 | Medium | 5 | `file-buckets.ts:76-103`; `files.service.ts:150-151` | MIME from client-declared Content-Type only | Sniff leading bytes; cross-check declared type | High |
| FILE-04 | Medium | 5 | `files.service.ts:795-802` | `readStoredFileBuffer` buffers whole objects with no ceiling | Re-check `sizeBytes` before buffering | High |
| FILE-05 | Medium | 5 | `files.controller.ts:36-48`; `file-buckets.ts:46-52` | Single 4 GB multer cap for all routes | Per-route multer limits; reconcile with INFRA-04 | High |
| PII-01 | Medium | 10 | `packages/db/src/schema.ts` | No application-level encryption of PII | Envelope-encryption helper for ID numbers and KYC payloads | High |
| PII-02 | Medium | 10 | `user-soft-delete.ts:10-13` | No purge/retention logic | Cascade `deletedAt`; add a retention cron | High |
| PII-03 | Medium | 10 | `doconchain-adapter.service.ts` | Full bearer token logged when `DOCONCHAIN_LOG_SENSITIVE=true` | Refuse the flag in production | High |
| PII-04 | Medium | 10 | email-mfa / email-verification services | Plaintext OTP + email logged outside production | Gate on `=== "development"` | High |
| PII-05 | Medium | 10 | `audit.interceptor.ts:42-53` | Audit rows record only `{path}`; `targetId` hardcoded null | Capture `targetId` from params/response | High |
| PII-06 | Medium | 10 | `schema.ts:348`; hyperverge-webhook | Full provider KYC payload persisted verbatim, unencrypted | Store allowlisted subset; encrypt remainder | High |
| HOOK-01 | Medium | 9 | `admin.service.ts:1304-1324` | Per-sub-org DocOnChain `clientSecret` plaintext and returned in API | Encrypt; mask by default with audited reveal | High |
| HOOK-02 | Medium | 9 | `tlpe-jwt.ts:156-161` | Notify JWT has no jti/nonce and no iat window | Persist processed ids; add freshness window | High |
| HOOK-03 | Medium | 9 | `payment-webhook.service.ts:23-38` | Generic gateway webhook has no replay/idempotency guard | Timestamp in HMAC; store processed event ids | Medium |
| LOGIC-01 | Medium | 13 | `payment-tlpe-webhook.service.ts:107-118` | Capture update and downstream credit not in one transaction | Wrap in a transaction or make reconciler authoritative | Medium |
| API-04 | Medium | 7 | `app.config.ts:35-38`; env configs | CORS origins split with no empty/wildcard rejection | Validate and filter parsed lists | High |
| API-05 | Medium | 7 | `proxy-app-gates.ts:15-29, 109-136` | MFA gate fails open; `isAllowedPath` uses `startsWith` | Exact matches; rely on fixed server guard | High |
| API-06 | Medium | 7 | `health.service.ts:15-23` | `/health` returns version, uptime, environment unauthenticated | Return `{status}` only on the public probe | High |
| API-07 | Medium | 7 | `http-exception.filter.ts:41-55` | `details` echoes arbitrary non-standard keys | Whitelist keys in production | Medium |
| API-08 | Medium | 7 | `next.config.ts:29-36`; staging-edge.conf | Blanket `/api/:path*` rewrite exposes internal routes | Edge deny for metrics/docs/spec.json/internal/ | High |
| SEC-02 | Medium | 6 | env validators | `skipValidation: !!process.env.CI` disables all env validation | Gate on `npm_lifecycle_event` only | High |
| SEC-03 | Medium | 6 | `verify-manual-unlock.ts:6-10` | Unauthenticated server action; `===` password comparison | Require session; `timingSafeEqual`; rate-limit | High |
| SEC-04 | Medium | 6 | `cert-exam.service.ts:776-784` | `CERT_EXAM_DEV_ASSIST=true` enables perfect-score submission in production | Hard-disable when `NODE_ENV === "production"` | High |
| DEP-02 | Medium | 11 | `pnpm-workspace.yaml:26` | drizzle-orm/drizzle-kit pinned to beta git build | Pin a stable release or record explicit acceptance | High |
| DEP-03 | Medium | 11 | `.github/workflows/*.yml` | Third-party actions tag-pinned, not SHA-pinned | Pin every third-party action to a full commit SHA | High |
| DEP-04 | Medium | 11 | `apps/ai-service/requirements.txt` | Exact pins but all early-2025; pymupdf parses untrusted PDFs | Run `pip-audit`; refresh pymupdf, fastapi, openai | Medium |
| INFRA-02 | Medium | 12 | `apps/ai-service/Dockerfile` | Runs as root; no healthcheck; base tag not digest-pinned | Add non-root `USER`; pin by digest | High |
| INFRA-03 | Medium | 12 | `docker-compose.production.yml:72-105` | Omits required `S3_*` and `COMPLIANCE_EXPORT_SIGNING_KEY` | Add required vars or document the host `.env` | High |
| INFRA-04 | Medium | 12 | `docker/nginx/staging-edge.conf:18-51` | No `client_max_body_size`, `limit_req`, `server_tokens off`, headers, or deny rules | Single consolidated edge config change | High |

### Low / Info

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| AUTH-12 | Low | 1 | `session-liveness.service.ts:46` | Liveness transaction id uses `Math.random()` | `randomUUID()` | High |
| AUTH-13 | Low | 1 | `dev-admin.controller.ts:21, 41` | Dev role-sync controller registered in production | Exclude from module graph outside development | High |
| AUTH-14 | Low | 1 | email-mfa / email-verification | OTP pepper falls back to `""` when secret absent | Throw when absent | High |
| RL-10 | Low | 3 | `sliding-window-rate-limit.service.ts:35, 87` | In-memory hits Map never evicts; ZSET member uses `Math.random()` | Periodic prune; `randomUUID()` | High |
| INJ-04 | Low | 4 | `auth-profile.service.ts:227-239` | `ALTER TABLE … IF NOT EXISTS` on the request path | Move to a migration | High |
| INJ-05 | Low | 4 | `decrypt-doconchain-pdf.ts:98` | Document password passed as a CLI argument | Use `@file`/stdin | Medium |
| INJ-06 | Low | 4 | `location-verification.schema.ts:74` | `.passthrough()` on a third-party geo payload | Explicit field allowlist | High |
| INJ-07 | Info | 4 | `bootstrap.ts:105-138` | `execSync` with template-literal port — dev-only | Prefer `execFileSync` | High |
| FILE-06 | Low | 5 | `file-storage.adapter.ts:226` | Disk adapter returns a fake URL from `getSignedGetUrl` | Throw instead | High |
| FILE-07 | Info | 5 | document-conversion / decrypt-doconchain-pdf | Temp dirs in shared `os.tmpdir()` with default permissions | `mkdtemp` with `0o700` | High |
| PII-07 | Low | 10 | `files.service.ts:821-842` | File soft-delete never removes the S3 object | Enqueue deletion after retention window | High |
| PII-08 | Low | 10 | `session-liveness.service.ts:246-252` | KYC reference face image pulled into memory as base64 data URL | Stream and discard | Medium |
| PII-09 | Low | 10 | `compliance-export.service.ts:93-97` | Manifest signature silently null when key unset | Throw when unset | High |
| HOOK-04 | Low | 9 | `payment-tlpe-webhook.service.ts:83-95` | Intent lookup falls back to JSONB match on `tlpeTransactionId` | Drop the metadata fallback after PAY-01 | Medium |
| LOGIC-04 | Low | 13 | tokens / tlpe-intent-sync | Sync cooldown and in-flight maps are per-process | Move throttle to Redis | High |
| PAY-05 | Low | 8 | `payments.service.ts:86-115` | `createAdminRetakeGrant` inserts already-succeeded intent; audit not atomic | Single transaction | High |
| API-09 | Low | 7 | `app.config.ts:39-45` | `X-Qlegal-Document-Password` is a CORS-exposed response header | Deliver out-of-band | High |
| API-10 | Low | 7 | legal-templates editor components | Legal-document drafts in localStorage, no expiry, no clear-on-logout | Use server-side draft API; clear on sign-out | High |
| API-11 | Low | 7 | `internal-ai-resolve.controller.ts:17-29` | `/api/v1/internal/ai/*` protected only by shared token | Edge deny rule | Medium |
| RT-01 | Low | 14 | `events.gateway.ts:96-99, 233-238` | `activeRecordingNotices` is per-process | Store in Redis | High |
| RT-02 | Low | 14 | `livekit-token.service.ts:28-30, 68-87` | `LOAD_TEST_MODE=true` returns a mock token | Add local `NODE_ENV` assertion | High |
| RT-03 | Info | 14 | `ws-client.ts:141-149` | WS lifecycle logging is dev-gated; no token logged | No action | High |
| SEC-05 | Low | 6 | `docker-compose.yml:61-62, 79-80` | Dev compose loads whole `.env` files via `env_file` | Enumerate variables | High |
| SEC-06 | Low | 6 | `ci.yml:77-78` | test job grants `pull-requests: write` while running third-party actions | Split commenting into a minimal-permission job | Medium |
| DEP-05 | Info | 11 | `tlpe-probe-brands.mjs:10-24` | Dev script parses `../.env` and calls live TLPE | Move under a gitignored path | High |
| INFRA-05 | Low | 12 | backend / root Dockerfiles | Runner stages copy full `node_modules` incl. devDependencies | `--prod` install in a deps stage | High |
| INFRA-06 | Low | 12 | `docker-compose.production.yml:26` | Production edge mounts `staging-edge.conf` | Add `production-edge.conf` | High |
| INFRA-07 | Low | 12 | `docker-compose.yml:51, 78` | Dev compose binds web/backend to all interfaces | Prefix `127.0.0.1:` | High |
| INFRA-08 | Low | 12 | `docker-compose.production.yml:32-37` | Edge healthcheck is `nginx -t` (syntax, not serving) | Use `/healthz` | High |
| AUTH-15 | Info | 2 | `mock-scenario.util.ts:19-42` | `X-Mock-Scenario` header forces 404/500/empty with no environment gate | Return null unless non-production | High |

---

## 3. Detailed Findings (Critical & High)

### PAY-01 — Client-controlled transaction hint settles arbitrary payment intents · Critical

The resolver gives the client hint absolute precedence:

```ts
// apps/backend/src/services/tlpe/tlpe-sync-transaction-ids.ts:69-75
const intentId = input.intentId.trim()
const hinted = input.transactionIdHint?.trim()
if (isUsableTlpeGatewayId(hinted, intentId)) return [hinted]  // ← wins over stored ids
```

`isUsableTlpeGatewayId` only checks the string is non-empty and differs from the intent id. The hint originates in the public contract (`tokens.schema.ts:137`), flows through the controller, and is written onto the intent before syncing. On a paid result the intent is captured and credited with no verification that the remote transaction belongs to it.

**Attack scenario.** The attacker buys ₱30 of tokens legitimately and captures the gateway transaction id from the AltPayNet return URL (`?transaction_id=…`). They call `tokens.purchase({ amountPhp: 49980 })` to create a new intent, then immediately `tokens.getPurchaseStatus({ paymentIntentId: <new>, syncFromRemote: true, tlpeTransactionId: <the ₱30 paid id> })`. TLPE confirms that transaction is paid, the ₱49,980 intent flips to succeeded, and 1,666 tokens are credited. The loop repeats indefinitely with a fresh intent each time. Tokens fund KYC verifications, LiveKit sessions and document processing — all real provider cost — and clear existing token debt.

**Fix.** Hint may only confirm, never override. Add the verification the HitPay path already performs (`appointments.service.ts:3511-3522`):

```ts
if (remote.merchantReferenceId && remote.merchantReferenceId !== intent.id) return null
if (typeof remote.amountPhp === "number" && Math.floor(intent.amount) !== remote.amountPhp) return null
```

Also add a unique index so one gateway transaction can settle at most one intent:

```sql
CREATE UNIQUE INDEX payment_intents_external_id_uidx
  ON payment_intents (external_id) WHERE external_id IS NOT NULL AND status = 'succeeded';
```

### AUTH-01 — Committed operator credentials auto-provisioned in every environment · Critical

`DevAdminBootstrapService.onModuleInit` (`dev-admin-bootstrap.service.ts:48-93`) contains no `NODE_ENV` check. On every boot, in every environment, it creates/updates `superadmin@qlegal.local` with a committed default password and force-promotes `platformRole: "super_admin"`. Credentials are literals in `dev-admin.constants.ts:2-9`. `BootstrapModule` is imported unconditionally (`app.module.ts:48`).

**Attack scenario.** Anyone with repository read access (or who guesses the pattern from the public `/admin/signin` and `/superadmin/signin` routes) authenticates against production as `superadmin@qlegal.local`. Because the role is re-asserted on every boot, revoking it in the database is undone at the next deploy. The attacker gains full super_admin: user list with emails, identity-audit records, KYC review decisions, payment and refund approval, token ledgers, and DocOnChain credential retrieval.

**Fix.**

```ts
// bootstrap.module.ts
@Module({
  imports: [SessionModule],
  controllers: env.NODE_ENV === "production" ? [] : [DevAdminController],
  providers:   env.NODE_ENV === "production" ? [] : [DevAdminBootstrapService],
})
export class BootstrapModule {}
```

Delete the password literals; source them from env in development only.

### AUTH-02 / AUTH-03 / AUTH-04 — MFA defeatable three ways · High

- **AUTH-02**: `markAdminSessionVerified` sets `mfaVerifiedAt` after checking only that the user is admin/super_admin — no OTP is consumed. The route is whitelisted by `EmailVerifiedGuard`, so it is reachable while the session is MFA-pending.
- **AUTH-03**: `session-context.middleware.ts` uses `url.includes("/auth/")` against `req.originalUrl` (which contains the query string). Appending `?_=/auth/` skips session resolution and the guard fails open.
- **AUTH-04**: `verifyOtp` has no attempt counter, no lockout, and no rate limiter. Combined with the missing transport limit (RL-03), a 6-digit code with a 5-minute TTL is brute-forceable.

**Fix.** Delete the AUTH-02 endpoint. Match on parsed pathname and make the guard fail closed. Add an `attempt_count` column capped at 5 plus a transport rate limit on verify.

### AUTH-05 / AUTH-06 / AUTH-07 · High

- **AUTH-05**: `useSecureCookies` can be false in production when `BETTER_AUTH_URL` is unset and Google OAuth is disabled.
- **AUTH-06**: `ticket.list` / `ticket.get` return every support ticket (name, email, free-text concern) to any authenticated user.
- **AUTH-07**: `emailVerified: true` is forced in both user-create hooks; email ownership is never proven.

### RL-01 / RL-02 / RL-04 · High

- **RL-01**: No `rateLimit` configuration on Better Auth; the versioned mount adds none and is registered before Nest guards.
- **RL-02**: `getClientIp` trusts the leftmost `X-Forwarded-For` value; every IP-keyed limit is bypassed with one header.
- **RL-04**: The limiter fails open on Redis error and falls back to per-process memory, multiplying every effective limit by the replica count.

### FILE-01 / FILE-02 · High

- **FILE-01**: `virusScanStatus` is written as `"pending"` on every upload and never read on any serve path. A designed scanning pipeline that was never wired up.
- **FILE-02**: Four `…ById` methods (`getSignedDownloadUrlById`, `openDownloadStreamById`, `readStoredFileBuffer`, `pipeStoredFileToResponse`) skip the ownership predicate entirely. Safety depends entirely on each caller remembering to check first.

### PAY-02 / PAY-03 / PAY-04 · High

- **PAY-02**: `payment.create` persists client-supplied amount, purpose and description with no server-side pricing.
- **PAY-03**: Every wallet/token balance mutation is a non-atomic read-modify-write (no `FOR UPDATE`, absolute write). Concurrent requests lose updates.
- **PAY-04**: The same unverified TLPE transaction hint reaches the meeting-session settlement path.

### API-01 / API-02 / API-03 · High

- **API-01**: Zero security headers anywhere in the monorepo (no CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy).
- **API-02**: OpenAPI spec + Scalar UI mounted unauthenticated and reachable publicly via the Next.js `/api/*` rewrite. Includes the full Better Auth surface.
- **API-03**: `/api/v1/metrics` is `@AllowAnonymous()` and publicly reachable through the same rewrite.

### SEC-01 / DEP-01 / INFRA-01 · High

- **SEC-01**: `BETTER_AUTH_SECRET: z.string()` with no minimum length; `.env.example` ships a usable weak default.
- **DEP-01**: `postinstall` runs `pnpm dlx sherif@latest` — unpinned remote code execution on every install (developer machines, CI, Docker builds).
- **INFRA-01**: Backend published to `0.0.0.0:3000` in staging and production compose, completely bypassing the Nginx edge. This is the concrete reachability path for public docs, public metrics, and X-Forwarded-For spoofing.

---

## 4. Prioritised Remediation Roadmap

### 🔴 Block release — must be fixed and verified before production

| # | ID(s) | Owner area | Action |
|---|-------|------------|--------|
| 1 | PAY-01, PAY-04, HOOK-04 | services/tlpe, tokens, appointments | Hint may confirm, never override. Add merchant-reference + amount verification (mirror HitPay). Unique index on settled `external_id`. Drop JSONB metadata fallback. |
| 2 | AUTH-01, AUTH-13 | common/bootstrap | Gate BootstrapModule on `NODE_ENV !== "production"`; delete committed passwords. |
| 3 | INFRA-01, API-02, API-03, API-08, API-11 | docker-compose, nginx, swagger, metrics | Remove backend `ports:` mapping. Skip Swagger in production. Gate metrics. Add edge deny for metrics/docs/spec.json/internal/. |
| 4 | AUTH-02, AUTH-03, AUTH-04 | email-mfa, session, guards | Delete no-OTP admin verify endpoint. Fix middleware pathname matching + fail-closed guard. Add OTP attempt counter + rate limit. |
| 5 | FILE-01, FILE-02 | files | Enforce scan status in shared predicates (or explicit written risk acceptance). Mark `…ById` methods as trusted-caller-only. |
| 6 | AUTH-05, SEC-01, SEC-02 | packages/auth, env.config | `useSecureCookies` from `NODE_ENV`; `BETTER_AUTH_SECRET.min(32)` + placeholder rejection; remove `CI` from `skipValidation`. |
| 7 | AUTH-06 | tickets | Add role guards to `ticket.list` and `ticket.get`. |
| 8 | PAY-02, PAY-03 (+LOGIC-02/03) | payments, wallet, tokens | Server-compute payment amounts. Convert all balance mutations to atomic guarded SQL. |
| 9 | RL-01, RL-02, RL-04 | packages/auth, http, rate-limit | Configure Better Auth `rateLimit`. Fix `getClientIp` + bound `trust proxy`. Add `failClosed` for auth-class limits. |
| 10 | API-01 | next.config, bootstrap | Add `headers()` block and helmet. |
| 11 | DEP-01 | root package.json | Pin sherif; remove from postinstall. |
| 12 | AUTH-07 | packages/auth | Product decision: enable real email verification or formally accept and document the risk. |

### 🟠 Fix within 30 days

AUTH-08 (admin self-promotion) · AUTH-09 (open redirect) · AUTH-10 (invite token hardening) · AUTH-11 (session revocation) · RL-05–RL-09 (abuse limits) · INJ-01 (parameterise `sql.raw`) · INJ-02, INJ-03 (bound inputs) · FILE-03–FILE-05 (MIME sniffing, buffer ceilings, per-route multer) · PII-03, PII-04 (log guards) · PII-05 (audit targetId) · HOOK-01 (encrypt/mask DocOnChain secrets) · HOOK-02, HOOK-03 (webhook replay/idempotency) · LOGIC-01 (transactional capture) · API-04–API-08 (CORS validation, proxy gate, health, error details) · SEC-03 (server-action auth) · SEC-04 (hard-disable dev exam in production) · DEP-03 (SHA-pin actions) · DEP-04 (Python advisory scan) · INFRA-02, INFRA-03, INFRA-04 (AI-service user, prod compose vars, edge hardening) · plus the outstanding `pnpm audit --prod` and `pip-audit` runs.

### 🟡 Hardening backlog

AUTH-12, AUTH-14, AUTH-15 · RL-10 · INJ-04–INJ-07 · FILE-06, FILE-07 · PII-01, PII-02 (encryption-at-rest and retention — larger design work; start the design now) · PII-07–PII-09 · PAY-05 · LOGIC-04 · API-09, API-10 · RT-01, RT-02 · SEC-05, SEC-06, DEP-05 · DEP-02 (Drizzle beta decision) · INFRA-05–INFRA-08.

---

## 5. Quick Wins Checklist (under a day each)

| ☐ | ID | File | One-line change |
|---|----|------|-----------------|
| ☐ | AUTH-01 | `apps/backend/src/common/bootstrap/bootstrap.module.ts` | Wrap controllers/providers in `env.NODE_ENV === "production" ? [] : [...]` |
| ☐ | INFRA-01 | `docker-compose.production.yml:68-69`, `docker-compose.staging.yml:73-74` | Delete the `ports:` block (keep `expose:`) |
| ☐ | API-02 | `apps/backend/src/bootstrap.ts:259` | `if (env.NODE_ENV !== "production") await setupSwagger(app)` |
| ☐ | AUTH-02 | `apps/backend/src/modules/v1/email-mfa/email-mfa.http.controller.ts` | Delete the controller and `markAdminSessionVerified` |
| ☐ | AUTH-06 | `apps/backend/src/modules/v1/tickets/tickets.controller.ts:14, 21` | Add `@UseGuards(QlegalSessionGuard, RoleGuard)` + `@Roles("admin","super_admin")` |
| ☐ | AUTH-08 | `apps/backend/src/modules/v1/admin/admin.controller.ts:92` | Add `@Roles("super_admin")` above `@Implement(v1.admin.updateUserRole)` |
| ☐ | AUTH-05 | `packages/auth/src/config.ts:350` | `const useSecureCookies = isProduction \|\| (baseURL?.startsWith("https://") ?? false)` |
| ☐ | SEC-01 | `env.config.ts:48`, `packages/auth/src/config.ts:23` | `z.string().min(32)` |
| ☐ | SEC-01 | `apps/backend/.env.example:27` | Blank the value; add `# generate: openssl rand -base64 48` |
| ☐ | SEC-02 | `env.config.ts:482`, `apps/web/env.ts:102`, `packages/auth/src/config.ts:39` | Drop `!!process.env.CI \|\|` from `skipValidation` |
| ☐ | SEC-04 | `cert-exam.service.ts:777` | `if (env.NODE_ENV === "production") throw new ORPCError("FORBIDDEN", …)` |
| ☐ | DEP-01 | `package.json:34-35` | Pin `sherif@<version>`; delete postinstall |
| ☐ | AUTH-03 | `session-context.middleware.ts:14-15` | Split on `?` before the startsWith/includes checks |
| ☐ | AUTH-09 | `appointments/liveness/callback/page.tsx:70, 77` | Wrap both in `safeLobbyRedirect(redirectUrl, appointmentId)` |
| ☐ | AUTH-12 | `session-liveness.service.ts:46` | Replace `Math.random()` with `randomUUID()` |
| ☐ | RL-02 | `common/http/client-ip.ts` + `bootstrap.ts:265` | Take the right-hand hop; set `trust proxy` to `1` |
| ☐ | API-01 | `apps/web/next.config.ts` | Add the `headers()` block |
| ☐ | API-03 | `metrics.controller.ts:14` | Require `Authorization: Bearer ${env.METRICS_SCRAPE_TOKEN}` |
| ☐ | API-06 | `health.service.ts:15-23` | Return `{status, timestamp}` only on the public probe |
| ☐ | INFRA-04 | `docker/nginx/staging-edge.conf` | Add `server_tokens off;`, `client_max_body_size`, `limit_req_zone`, and the `/api/v1/(metrics\|docs\|spec\.json\|internal/)` deny |
| ☐ | INFRA-02 | `apps/ai-service/Dockerfile` | Add `RUN adduser --system app` + `USER app` |
| ☐ | INFRA-07 | `docker-compose.yml:51, 78` | Prefix both port mappings with `127.0.0.1:` |
| ☐ | PII-03 | `doconchain-adapter.service.ts:150` | `return env.NODE_ENV !== "production" && env.DOCONCHAIN_LOG_SENSITIVE === "true"` |
| ☐ | PII-04 | `email-mfa.service.ts:179`, `email-verification.service.ts:95` | Change guard to `env.NODE_ENV === "development"` |
| ☐ | SEC-03 | `verify-manual-unlock.ts` | Add a session check and `timingSafeEqual` |
| ☐ | INJ-02 | tickets / sub-orgs / appointments schemas | Add `.max(5000)` / `.max(2000)` / `.max(120)` |
| ☐ | AUTH-15 | `mock-scenario.util.ts:19` | `if (env.NODE_ENV === "production") return null` |
| ☐ | DEP-03 | `.github/workflows/*.yml` | Replace action tags with full commit SHAs |

---

## Appendix — Positive Assurance by Area

Documenting what was verified as correct, so clean areas are recorded as checked rather than merely silent.

**Area 1 — Authentication & Session Management**  
OTP generation is CSPRNG (`crypto.randomInt`), hashed at rest with a secret pepper, and single-use inside a transaction. Booking invite tokens use `randomBytes(24)`, SHA-256 at rest, 7-day expiry and `timingSafeEqual`. Session guest invites follow the same pattern with 48-hour expiry. Role is always derived server-side from `users.platformRole` plus profile rows and re-derived per request, so soft-delete and role changes take effect immediately. OAuth state is delegated to Better Auth with explicit stale-cookie cleanup and a production https assertion when OAuth is enabled. Post-auth navigation rejects absolute and protocol-relative targets. ENP self-service does not grant the role — `effectiveAppRole` requires completed onboarding.

**Area 2 — Authorization & Access Control**  
Session context is bound to the authenticated user in every controller using the pattern — mismatch throws FORBIDDEN. File read/delete is guarded before the handler; upload is tenancy- and role-scoped with `TenancyGuard` validating against `q.subOrgIds`. Privileged upload purposes cannot be smuggled through the generic path. The compliance surface is gated at class level on all three controllers. Admins cannot delete operator accounts or themselves.

**Area 3 — Rate Limiting**  
The Redis sliding window is a single atomic Lua script with no check-then-act race. Where limits exist they are keyed correctly on `userId` (file uploads, meeting documents, contract-ai, contract-copilot, registry SC bulk sync). Concurrent TLPE syncs are de-duplicated by an in-flight promise map.

**Area 4 — Input Validation & Injection**  
No SQL injection. All ~25 tagged-sql sites interpolate via `${}` (Drizzle-parameterised). No XSS sink reachable by user content. No command injection — both production `child_process` users pass argument arrays to `execFile`. No template injection — Docxtemplater is constructed without a parser. No path traversal — `safeOriginalFileName` and `safePathSegment` sanitise thoroughly; multer writes to `randomUUID()` names. No SSRF — no endpoint fetches a user-supplied URL; LMS base URL is host-allowlisted. Pagination is capped at 100–200 everywhere.

**Area 5 — File Upload**  
Storage keys are tenancy-bound and enforced at the adapter on every write. Presigned URLs are GET-only and short-lived (1 h user, 15 min compliance, 120 s AI). Purpose↔bucket binding is enforced. SHA-256 is computed by streaming. Temp files are cleaned in `finally` on every path. Production refuses to boot without S3. Zip-bomb defences are explicit and correct (archive bytes, entry count, XML part count, per-part and total uncompressed size all checked before decompression).

**Area 6 — Secrets & Configuration**  
No live secret is committed anywhere; all `.env.example` values are placeholders or commented-out blanks. `.env` is excluded from git and from every Docker build context; `.git` is excluded from build contexts. No Dockerfile copies `.env` or receives a secret as ARG. All 13 `NEXT_PUBLIC_*` variables are non-sensitive. Backend application code has zero direct `process.env` reads for secrets. CI uses `pull_request`, never `pull_request_target`. Deploy workflows do not check out untrusted code. The load-test profile fails closed and is genuinely rigorous. Destructive DB scripts are guarded. Turbo does not leak secrets into cache keys.

**Area 7 — API & Transport**  
CORS is an explicit allowlist with credentials, never a wildcard or reflected origin. No stack traces, driver errors or SQL fragments reach clients. No tokens or auth state in browser storage — session handling is entirely HttpOnly-cookie based. Exactly one server action and one custom route handler exist. The service worker takes no attacker-controlled navigation target. The proxy hardens router data responses with `Vary` and `no-store` and fails safe on its own errors. Same-origin architecture avoids cross-origin cookie exposure.

**Area 8 — Payments**  
HitPay sync validates reference and amount before capture — the reference implementation for the PAY-01 fix. Token purchase amounts are server-validated against a pricing invariant. Ledger idempotency is enforced by four database indexes. Credit application is a pure, tested function that repays debt before balance. Session token charges are server-computed from participants and documents. Admin payment override is state-guarded and attributed. The exam-retake grant is single-use. The browser never asserts payment success.

**Area 9 — Webhooks & Integrations**  
All four inbound webhooks verify authenticity before doing work (TLPE Authorization + JWT, generic gateway HMAC-SHA256, Hyperverge HMAC-SHA256, LiveKit SDK WebhookReceiver). Every signature comparison is constant-time with a length pre-check. HMACs are computed over exact raw request bytes. The Hyperverge webhook is explicitly idempotent and writes an audit row for every outcome.

**Area 10 — Data Protection & Privacy**  
The compliance access log is tamper-evident and append-only — hash-chained rows serialised under `pg_advisory_xact_lock`, with a full-chain `verify()` and no update or delete method. Compliance reads are logged with actor and role before streaming. Exports are integrity-bound with `exportSha256` + `chainHeadHash`, HMAC-signed. Admin mutations are audited. KYC images are not persisted by this platform. Sensitive-value redaction exists and is the default. No `console.*` in backend source.

**Area 11 — Dependency & Supply Chain**  
`--frozen-lockfile` is used in every install path. Install-time build scripts are allowlisted, not blanket-enabled. Versions are centrally pinned via the workspace catalog. `packageManager` is pinned exactly and matches all Dockerfiles. Python deps use exact `==` pins. The pre-push hook runs tests only. No `prepare`/`postinstall` in any workspace package (only the root one flagged as DEP-01).

**Area 12 — Infrastructure**  
Four of five images run as an explicitly created non-root user. Multi-stage builds with `turbo prune --docker` keep source and build tooling out of the runtime image. Base images are tag-pinned to minor versions, never `latest`. Healthchecks exist on the meaningful services. `restart: unless-stopped` and explicit CPU/memory limits on the backend. No privileged containers, no added capabilities, no host-path volume mounts. `depends_on` uses `condition: service_healthy`. No database or Redis service is defined in staging or production compose. The load-test compose is properly isolated. The nginx edge forwards the correct proxy headers and handles WebSocket upgrade properly.

**Area 13 — Business Logic**  
The distributed lock is correct — `SET NX PX` acquire and a compare-and-delete Lua release. Cancellation-fee policy cannot be dodged via reason code. Deferred fees are collected on the next quote checkout. No-show fee allocation is idempotent per appointment. Stale checkouts are reaped rather than left settleable.

**Area 14 — WebSockets, LiveKit & Real-time**  
The cleanest area audited. Socket authentication is server-side from handshake cookies, never a client-sent identifier. Every privileged event re-authorises against the database. All payloads are Zod-validated. Gateway CORS uses the env allowlist with credentials. LiveKit grants contain no client-controlled value — `roomJoin`, `canPublish`, `canSubscribe`, `canPublishData` and four explicit sources; no `roomAdmin`, no `roomCreate`, no `recorder`. Room name and identity are server-derived. TTL is 15 minutes. Minting is gated behind the full lobby check (status, KYC, government-ID validity, liveness, recent allowed location). Guest join is a separate, strictly-scoped path. Recording cannot be restarted after finalize and mid-session stop is disabled outright. The API secret never leaves the server; the WS client embeds no secret.

---

**Audit complete.** All seven phases finished. No repository files were created, modified or deleted at any point during the audit itself.

**Open gaps to track:**

1. Live `pnpm audit --prod` and `pip-audit` were never run (read-only constraint). Treat as an outstanding item rather than a clean result.
2. PII-01 (encryption at rest) and PII-02 (retention) are in the hardening backlog on effort grounds, not risk grounds. For a platform holding notarial records and government IDs they deserve a design decision starting now, in parallel with the blocking fixes.
