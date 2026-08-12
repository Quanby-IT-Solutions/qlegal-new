# QLegal Security Remediation — Tickets

Source: Pre-Production Security Audit (2026-08-11). Every ticket cites its audit finding ID(s) and file:line targets. Waves: 🔴 blocking (audit roadmap #1–12) → 🟠 30-day → 🟡 backlog (Appendix). Flows A/B/C are defined in DOMAIN-MODEL.md.

---

## 1. Epic map

| Epic key | Label | Audit source | Note |
|---|---|---|---|
| `PMT` | Payments & Settlement Integrity | Areas 8, 9, 13 | Flow A invariant; atomic ledger; webhook idempotency. |
| `ATH` | Auth, Session & MFA | Areas 1, 2, 6 | Backdoor removal, MFA hard paths, guard coverage. |
| `EDG` | Edge & API Exposure | Areas 7, 12 | Single public reach path; headers; deny rules. |
| `THR` | Rate Limiting & Abuse | Area 3 | Owns the shared limiter; IP derivation first. |
| `FIL` | File Pipeline | Area 5 | Scan worker → enforcement → boundaries (order matters). |
| `CFG` | Secrets, Supply Chain & Build | Areas 6, 11, 12 | Env validation, pinning, container hardening, CI scans. |
| `PRV` | PII & Audit Integrity | Areas 9, 10 | Log guards, audit targetId, secret storage, retention. |
| `VAL` | Input Bounds | Area 4 | Parameterisation and size bounds. |
| `BLG` | Hardening Backlog | 🟡 tier | Appendix — titles + finding IDs only (per scope decision). |

## 2. Build order

🔴 Blocking (audit roadmap order):
1. **PMT-1** Verify gateway-transaction ownership before settlement
2. **ATH-1** Remove the production bootstrap backdoor
3. **EDG-1** Remove public backend port binding
4. **EDG-2** Disable Swagger in production; token-gate metrics
5. **EDG-3** Consolidated Nginx edge hardening + deny rules
6. **ATH-2** Delete the no-OTP admin MFA verify endpoint
7. **ATH-3** Pathname-matched session context; fail-closed guard
8. **THR-2** Correct client-IP derivation; bound trust proxy
9. **ATH-4** OTP attempt lockout + verify rate limit
10. **FIL-1** ClamAV scan worker + status lifecycle + backfill
11. **FIL-2** Enforce scan status on every serve path
12. **FIL-3** Trusted-caller boundary on `…ById` file methods
13. **ATH-5** Secure cookies + unconditional production URL assertion
14. **CFG-1** Strong auth secret + always-on env validation
15. **ATH-7** Role-guard the support-tickets endpoints
16. **PMT-2** Server-compute payment amounts
17. **PMT-3** Atomic balance mutations
18. **THR-1** Configure Better Auth rate limiting
19. **THR-3** Fail-closed mode for auth-class limits
20. **EDG-4** Security headers on web and backend
21. **CFG-2** Remove unpinned postinstall remote code
22. **ATH-6** Require real email verification

🟠 30-day (dependency order): PMT-4, PMT-5 · ATH-8, ATH-9, ATH-10, ATH-11, ATH-12 · EDG-5, EDG-6, EDG-7, EDG-8 · THR-4, THR-5, THR-6, THR-7 · FIL-4, FIL-5 · CFG-3, CFG-4, CFG-5, CFG-6, CFG-7 · PRV-1, PRV-2, PRV-3, PRV-4 · VAL-1, VAL-2

---

## 3. Full tickets

### Epic: `PMT`

---

**Title:** [PMT-1] Verify gateway-transaction ownership before settling any intent
**Epic:** `PMT`
**Problem / context:** PAY-01 (Critical), PAY-04, HOOK-04. `resolveTlpeSyncTransactionIds` gives a client-supplied `tlpeTransactionId` precedence over the intent's stored gateway id (`tlpe-sync-transaction-ids.ts:69-75`) and nothing verifies the remote transaction belongs to the intent — one real ₱30 payment settles unlimited intents on both the token path (`tokens.service.ts:1485-1536`) and the meeting-session path (`appointments.service.ts:3544-3552`).
**User story:** As the platform operator, I want a gateway transaction to settle only the intent it actually references, at the exact amount, at most once, so that payments cannot be replayed to mint free tokens or unpaid sessions.
**Acceptance criteria:**
- *Given* an intent with a stored gateway id, *when* a sync request supplies a different `tlpeTransactionId` hint, *then* the stored id is used and the hint is ignored (hint confirms, never overrides).
- *Given* a remote transaction whose `merchantReferenceId` ≠ the intent id or whose amount ≠ `Math.floor(intent.amount)`, *when* sync runs, *then* the intent is **not** captured, no credit occurs, and a discrepancy is logged and audited.
- *Given* a gateway id already attached to a `succeeded` intent, *when* any second intent tries to settle with it, *then* the insert fails on the unique index and the intent stays `pending`.
- *Given* the PAY-01 exploit test (₱30 paid id vs ₱49,980 intent), *when* run, *then* it fails to credit.
- *Given* a legitimate matching transaction, *when* sync runs, *then* capture + credit succeed exactly as today.
**In scope:** Reference + amount verification mirroring the HitPay path (`appointments.service.ts:3511-3522`) applied to the TLPE token and session paths; `CREATE UNIQUE INDEX payment_intents_external_id_uidx ON payment_intents (external_id) WHERE external_id IS NOT NULL AND status = 'succeeded'`; remove the JSONB `tlpeTransactionId` metadata fallback (`payment-tlpe-webhook.service.ts:83-95`); regression tests encoding the exploit.
**Out of scope:** Client-supplied amounts on create (PMT-2); non-atomic balance writes (PMT-3); webhook transactionality (PMT-4); replay guards (PMT-5).
**Technical notes:** **Flow A** is the spec. Touches `tlpe-sync-transaction-ids.ts`, `tokens.service.ts`, `appointments.service.ts`, `payment-tlpe-webhook.service.ts`, one migration. Verification helper is shared so both consumer paths call one function. Audit every rejected settlement.
**Definition of done:** as standard, plus exploit regression test in CI.
**Dependencies:** none.

---

**Title:** [PMT-2] Server-compute payment amounts on `payment.create`
**Epic:** `PMT`
**Problem / context:** PAY-02. `payment.create` persists client-supplied amount, purpose and description (`payments.schema.ts:84-89`; `payments.service.ts:65-83`) with no server-side pricing.
**User story:** As the platform operator, I want payment amounts derived server-side from the priced entity so that clients cannot name their own price.
**Acceptance criteria:**
- *Given* a create request, *when* it arrives, *then* `amount`, `purpose`, `description` are absent from the input schema and any extra keys are rejected.
- *Given* a priced entity reference, *when* the intent is created, *then* the amount is computed server-side from that entity's pricing.
- *Given* a request for an entity the caller isn't authorized to pay for, *when* submitted, *then* it is denied and audited.
- *Given* existing legitimate flows (token purchase, session fees), *when* exercised, *then* amounts match the pricing invariant already validated on those paths.
**In scope:** Input-schema change; server pricing resolution keyed by purpose→entity; tests.
**Out of scope:** Settlement verification (PMT-1); ledger atomicity (PMT-3).
**Technical notes:** Mirror the already-correct token-purchase pricing invariant (audit Area 8 positive assurance). Touches `payments.schema.ts`, `payments.service.ts`.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [PMT-3] Atomic balance mutations across wallet and token ledgers
**Epic:** `PMT`
**Problem / context:** PAY-03 merged with LOGIC-02/03. Every balance update is a non-atomic read-modify-write with no row lock (`tokens.service.ts:1807-1823, 637-649`; `wallet.service.ts:1283-1294, 1237-1248`); concurrent requests lose updates or double-spend.
**User story:** As the platform operator, I want every balance mutation to be an atomic guarded write so that concurrent requests can never overdraw or lose ledger updates.
**Acceptance criteria:**
- *Given* a debit, *when* executed, *then* it is a single SQL `UPDATE … SET balance = balance - n WHERE … AND balance >= n` (or `SELECT … FOR UPDATE` in a transaction), and a 0-row result surfaces as insufficient-funds.
- *Given* N concurrent debits summing past the balance, *when* run in a concurrency test, *then* total debited never exceeds the starting balance.
- *Given* a credit tied to settlement, *when* applied, *then* it shares the settlement transaction (coordinates with PMT-1/PMT-4).
- *Given* the existing ledger idempotency indexes, *when* the refactor lands, *then* they remain the enforcement of exactly-once (audit Area 8 positive assurance — do not regress).
**In scope:** All four cited call sites plus a repo-wide sweep for the same pattern; concurrency tests.
**Out of scope:** Webhook transaction wrapping beyond credit (PMT-4).
**Technical notes:** Prefer atomic SQL over locks where possible. Touches `tokens.service.ts`, `wallet.service.ts`.
**Definition of done:** as standard, plus concurrency test in CI.
**Dependencies:** none (coordinate credit path with PMT-1).

---

**Title:** [PMT-4] Make webhook capture and downstream credit one transaction
**Epic:** `PMT`
**Problem / context:** LOGIC-01 (🟠). Capture update and downstream credit are separate operations (`payment-tlpe-webhook.service.ts:107-118`); a crash between them strands a paid-but-uncredited intent.
**User story:** As the platform operator, I want capture and credit to commit or roll back together so that no payment can be half-applied.
**Acceptance criteria:**
- *Given* a valid webhook, *when* processed, *then* capture + credit occur in one DB transaction.
- *Given* a failure after capture inside the transaction, *when* it rolls back, *then* the intent remains `pending` and the webhook retry re-processes cleanly (idempotent).
- *Given* the reconciler, *when* it finds a captured-uncredited intent from pre-fix data, *then* it completes the credit exactly once.
**In scope:** Transaction wrapping; reconciler backstop; tests.
**Out of scope:** Replay guards (PMT-5).
**Technical notes:** Reuses PMT-3's transactional credit function and PMT-1's unique index.
**Definition of done:** as standard.
**Dependencies:** PMT-1, PMT-3.

---

**Title:** [PMT-5] Replay and idempotency guards on inbound payment webhooks
**Epic:** `PMT`
**Problem / context:** HOOK-02, HOOK-03 (🟠). The TLPE notify JWT has no jti/nonce and no iat window (`tlpe-jwt.ts:156-161`); the generic gateway webhook has no replay/idempotency guard (`payment-webhook.service.ts:23-38`).
**User story:** As the platform operator, I want each webhook event processed at most once within a freshness window so that captured requests cannot be replayed.
**Acceptance criteria:**
- *Given* a TLPE notify JWT, *when* its `iat` is outside the freshness window or its id was already processed, *then* it is rejected and the rejection audited.
- *Given* a generic gateway webhook, *when* its event id was already processed, *then* it is acknowledged without re-applying effects.
- *Given* a first-time valid event, *when* processed, *then* its id is persisted in the same transaction as its effects.
**In scope:** Processed-event store (unique-indexed); freshness window; timestamp folded into the HMAC input where the gateway supports it; tests.
**Out of scope:** Signature schemes themselves (already correct — audit Area 9 positive assurance).
**Technical notes:** Touches `tlpe-jwt.ts`, `payment-webhook.service.ts`. Persist inside PMT-4's transaction.
**Definition of done:** as standard.
**Dependencies:** PMT-4.

---

### Epic: `ATH`

---

**Title:** [ATH-1] Remove the production bootstrap backdoor and committed credentials
**Epic:** `ATH`
**Problem / context:** AUTH-01 (Critical) + AUTH-13. `DevAdminBootstrapService.onModuleInit` (`dev-admin-bootstrap.service.ts:48-93`) creates `superadmin@qlegal.local` / committed password and re-asserts `super_admin` on every boot in every environment; the dev role-sync controller (`dev-admin.controller.ts:21,41`) is also registered in production.
**User story:** As the platform operator, I want no bootstrap accounts, credentials, or dev controllers to exist in production so that there is no standing backdoor that redeploys keep resurrecting.
**Acceptance criteria:**
- *Given* `NODE_ENV === "production"`, *when* the app boots, *then* `BootstrapModule` registers no providers and no controllers (excluded from the module graph, not guarded in-handler).
- *Given* the repo, *when* searched, *then* no password literal exists in `dev-admin.constants.ts` (dev creds come from env, dev-only).
- *Given* a production database containing the bootstrap account, *when* the fix deploys, *then* a migration/runbook step disables the account and strips its role — and the next boot does **not** re-create it.
- *Given* development, *when* booting, *then* the dev bootstrap still works from env-sourced values.
**In scope:** Module-graph gating (`app.module.ts:48`, bootstrap module); credential deletion; production cleanup migration + runbook note; boot test per environment.
**Out of scope:** Admin role-change authorization (ATH-8).
**Technical notes:** Follow the env-gating convention in DOMAIN-MODEL.md. Rotate/invalidate any environment where the account may have existed.
**Definition of done:** as standard, plus production cleanup verified.
**Dependencies:** none.

---

**Title:** [ATH-2] Delete the no-OTP admin MFA verify endpoint
**Epic:** `ATH`
**Problem / context:** AUTH-02. `POST /email/mfa/admin-session/verify` sets `mfaVerifiedAt` after checking only role, consuming no OTP (`email-mfa.service.ts:214-234`; `email-mfa.http.controller.ts:11-20`), and is reachable while MFA-pending.
**User story:** As a user with role `admin` or `super_admin`, I want my session marked MFA-verified only by a real OTP so that admin MFA cannot be self-bypassed.
**Acceptance criteria:**
- *Given* the codebase, *when* built, *then* the endpoint and `markAdminSessionVerified` no longer exist.
- *Given* an MFA-pending admin session, *when* any request to the removed path is made, *then* it 404s and the session stays unverified.
- *Given* a correct OTP via the standard verify path, *when* submitted, *then* verification proceeds normally.
**In scope:** Endpoint + service-method removal; whitelist entry removal from `EmailVerifiedGuard`; regression test.
**Out of scope:** OTP lockout (ATH-4); middleware matching (ATH-3).
**Technical notes:** Quick win per audit checklist. Confirm no frontend caller depends on it; if one does, point it at the real OTP flow.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-3] Match session-context routes on parsed pathname; fail the guard closed
**Epic:** `ATH`
**Problem / context:** AUTH-03. `session-context.middleware.ts:15` uses `url.includes("/auth/")` against `originalUrl` (query string included), so `?_=/auth/` skips session resolution and `EmailVerifiedGuard` (`email-verified.guard.ts:41-42`) fails open.
**User story:** As the platform operator, I want route matching to see only the parsed pathname and guards to deny when context is missing so that a query-string trick cannot bypass authentication state checks.
**Acceptance criteria:**
- *Given* any request, *when* the middleware matches routes, *then* it matches against the parsed pathname only (split on `?` / use `URL`), with `startsWith` semantics on exact prefixes.
- *Given* a protected route with `?_=/auth/` appended, *when* requested, *then* session context is resolved and the guard evaluates normally (regression test).
- *Given* a request where session context is absent on a guarded route, *when* the guard runs, *then* it **denies** (fail closed) and the denial is audited.
- *Given* genuine `/auth/*` paths, *when* requested, *then* behaviour is unchanged.
**In scope:** Middleware matching fix; guard fail-closed change; bypass regression tests.
**Out of scope:** The proxy-side gate with the same class of bug (EDG-6).
**Technical notes:** **Flow C** is the spec. Touches `session-context.middleware.ts`, `email-verified.guard.ts`.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-4] OTP attempt lockout and verify-path rate limit
**Epic:** `ATH`
**Problem / context:** AUTH-04 (merged with RL-03). `verifyOtp` has no attempt counter, lockout, or rate limit (`email-mfa.service.ts:236-290`; `email-verification.service.ts:145-197`) — a 6-digit, 5-minute-TTL code is brute-forceable.
**User story:** As a user with an MFA-protected account, I want OTP guessing capped so that my second factor cannot be brute-forced.
**Acceptance criteria:**
- *Given* an OTP, *when* the 5th failed attempt occurs, *then* the code is invalidated and a fresh one is required; the lockout is audited.
- *Given* the verify endpoint, *when* called past the transport rate limit, *then* requests are rejected via `SlidingWindowRateLimitService` keyed on user id (+ client IP secondarily).
- *Given* a correct OTP within limits, *when* submitted, *then* verification succeeds and the attempt counter resets.
- *Given* concurrent failed attempts, *when* racing, *then* the counter cannot be skipped (atomic increment).
**In scope:** `attempt_count` column (cap 5) on both OTP stores; limiter on both verify paths; tests including a race test.
**Out of scope:** Limiter fail-closed semantics (THR-3); IP derivation (THR-2).
**Technical notes:** Consumes the THR-owned limiter — pass `failClosed: true` once THR-3 lands. IP keying is only meaningful after THR-2.
**Definition of done:** as standard.
**Dependencies:** THR-2 (for the IP key); THR-3 (option availability — can land with user-id keying first).

---

**Title:** [ATH-5] Secure cookies and unconditional production URL assertion
**Epic:** `ATH`
**Problem / context:** AUTH-05. `useSecureCookies` resolves false in production when `BETTER_AUTH_URL` is unset and Google OAuth is disabled (`packages/auth/src/config.ts:319-326, 349-350, 175`).
**User story:** As the platform operator, I want session cookies always Secure in production and boot to fail if the auth URL is missing so that sessions can never ride plain HTTP.
**Acceptance criteria:**
- *Given* production, *when* config resolves, *then* `useSecureCookies` is true regardless of OAuth or `BETTER_AUTH_URL` (`isProduction || baseURL?.startsWith("https://")`).
- *Given* production with `BETTER_AUTH_URL` unset or non-https, *when* booting, *then* the app refuses to start with a clear error.
- *Given* development over http, *when* booting, *then* behaviour is unchanged.
**In scope:** Config derivation; unconditional production assertion; boot tests.
**Out of scope:** Secret strength (CFG-1); session revocation (ATH-11).
**Technical notes:** `packages/auth/src/config.ts` is shared across the wave — see the cross-epic ownership rule in DOMAIN-MODEL.md; land in build order.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-6] Require real email verification at signup
**Epic:** `ATH`
**Problem / context:** AUTH-07. Both user-create hooks force `emailVerified: true` (`packages/auth/src/config.ts:369-387, 414`); email ownership is never proven. PRD decision #2: enable real verification.
**User story:** As a new user, I want to prove ownership of my email before my account is usable so that a typo'd or squatted address cannot receive my legal notifications or reset my access.
**Acceptance criteria:**
- *Given* signup, *when* the account is created, *then* `emailVerified` is false and `requireEmailVerification: true` gates sign-in until the emailed link is clicked.
- *Given* the verification email, *when* the link is used, *then* the account verifies via the existing (CSPRNG, hashed, single-use) token machinery.
- *Given* pre-existing unverified-in-truth accounts, *when* the fix deploys, *then* the migration strategy is applied: accounts created before cutoff keep verified status (grandfathered), and this is documented.
- *Given* an unverified account, *when* it tries protected actions, *then* `EmailVerifiedGuard` denies.
**In scope:** Remove forced flags; `requireEmailVerification: true`; grandfathering migration + doc; signup e2e test.
**Out of scope:** OTP lockout (ATH-4); MFA endpoints (ATH-2).
**Technical notes:** Verify email delivery works in staging before production deploy — this change makes delivery availability user-facing. Touches `packages/auth/src/config.ts` (ownership rule applies).
**Definition of done:** as standard, plus staging delivery check recorded.
**Dependencies:** ATH-5 (same file, land after).

---

**Title:** [ATH-7] Role-guard the support-tickets read endpoints
**Epic:** `ATH`
**Problem / context:** AUTH-06. `ticket.list` / `ticket.get` return every ticket (name, email, free-text concern) to any authenticated user (`tickets.controller.ts:14-26`; `tickets.service.ts:14-24`).
**User story:** As a user with role `admin` or `super_admin`, I want ticket reads restricted to my roles so that support PII is not exposed to every account.
**Acceptance criteria:**
- *Given* a user with role `admin` or `super_admin`, *when* they call `ticket.list`/`ticket.get`, *then* results return as today.
- *Given* any other authenticated user, *when* they call either endpoint, *then* 403 and the denial is audited.
- *Given* an unauthenticated caller, *when* calling, *then* 401.
**In scope:** `@UseGuards(QlegalSessionGuard, RoleGuard)` + `@Roles("admin","super_admin")` on both handlers; tests.
**Out of scope:** Anonymous submit throttling (THR-4).
**Technical notes:** Enforce the role, not a job title, per DOMAIN-MODEL.md. Quick win.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-8] Restrict platform-role changes to super_admin; forbid self-targeting
**Epic:** `ATH`
**Problem / context:** AUTH-08 (🟠). An `admin` can promote self or anyone to `super_admin` (`admin.controller.ts:17, 92-101`; `admin.service.ts:355-371`).
**User story:** As a user with role `super_admin`, I want role changes reserved to my role and never self-applied so that privilege escalation requires a second person.
**Acceptance criteria:**
- *Given* a `super_admin`, *when* they change another user's role, *then* it succeeds and is audited with actor, target, old→new.
- *Given* an `admin`, *when* they attempt any role change, *then* 403 + audit.
- *Given* any actor, *when* they target their own account, *then* the change is rejected.
**In scope:** `@Roles("super_admin")` override on `updateUserRole`; self-target rejection; tests.
**Out of scope:** Bootstrap backdoor (ATH-1).
**Technical notes:** Touches `admin.controller.ts:92`, `admin.service.ts`.
**Definition of done:** as standard.
**Dependencies:** ATH-1.

---

**Title:** [ATH-9] Validate the liveness-callback redirect
**Epic:** `ATH`
**Problem / context:** AUTH-09 (🟠). `location.href = redirectUrl` runs unvalidated on two branches of the liveness callback (`appointments/liveness/callback/page.tsx:39, 69-80`) — an open redirect three lines below a correct validator.
**User story:** As a participant returning from liveness verification, I want the callback to send me only to in-app lobby destinations so that a crafted link cannot bounce me to a phishing site.
**Acceptance criteria:**
- *Given* any `redirectUrl`, *when* the callback navigates, *then* both branches route through `safeLobbyRedirect(redirectUrl, appointmentId)`.
- *Given* an absolute or protocol-relative external URL, *when* supplied, *then* navigation falls back to the safe lobby default.
- *Given* a legitimate lobby target, *when* supplied, *then* navigation works as today.
**In scope:** Wrap both branches; unit tests over hostile URLs.
**Out of scope:** none adjacent.
**Technical notes:** The validator already exists in the same file — use it.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-10] Harden DocOnChain invite tokens
**Epic:** `ATH`
**Problem / context:** AUTH-10 (🟠). Invite tokens are plaintext at rest with no expiry and no single-use (`admin.service.ts:1380`; `doconchain-invite.service.ts:87-99`).
**User story:** As the platform operator, I want invite tokens hashed, expiring, and single-use so that a database read or an old email cannot become a live credential.
**Acceptance criteria:**
- *Given* a new invite, *when* stored, *then* only its SHA-256 is at rest, with `expiresAt` and `consumedAt` columns.
- *Given* redemption, *when* the token is compared, *then* comparison is `timingSafeEqual` on hashes, and success sets `consumedAt`.
- *Given* an expired or consumed token, *when* presented, *then* it is rejected and audited.
- *Given* pre-existing plaintext tokens, *when* the migration runs, *then* they are hashed in place (or invalidated with re-issue, documented).
**In scope:** Schema migration; hashing + expiry + single-use; tests.
**Out of scope:** Sub-org clientSecret storage (PRV-3).
**Technical notes:** Mirror the booking-invite pattern the audit certifies as correct (Area 1 positive assurance).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [ATH-11] Revoke sessions on password change
**Epic:** `ATH`
**Problem / context:** AUTH-11 (🟠). No configured session revocation on password change (`packages/auth/src/config.ts:437-442`) — a stolen session survives the victim's password reset.
**User story:** As a user who changes my password, I want all other sessions revoked so that resetting my password actually evicts an attacker.
**Acceptance criteria:**
- *Given* a password change, *when* it completes, *then* all other sessions for the user are invalidated and the current one persists.
- *Given* a revoked session cookie, *when* replayed, *then* it is rejected.
- *Given* the change, *when* applied, *then* it is audited.
**In scope:** Explicit Better Auth option; e2e test with two sessions.
**Out of scope:** Cookie security (ATH-5).
**Technical notes:** Same shared config file — land after ATH-6 per the ownership rule.
**Definition of done:** as standard.
**Dependencies:** ATH-5, ATH-6 (file ordering only).

---

**Title:** [ATH-12] Authenticate and constant-time-compare the manual-unlock server action
**Epic:** `ATH`
**Problem / context:** SEC-03 (🟠). `verify-manual-unlock.ts:6-10` is an unauthenticated Next server action using `===` password comparison.
**User story:** As the platform operator, I want the manual-unlock action to require a session, compare in constant time, and be rate-limited so that it is not an anonymous oracle.
**Acceptance criteria:**
- *Given* no session, *when* the action is invoked, *then* it rejects before any comparison.
- *Given* a comparison, *when* performed, *then* it uses `timingSafeEqual` with a length pre-check.
- *Given* repeated failures, *when* past the limit, *then* attempts are throttled (limiter, user-keyed).
**In scope:** Session check; constant-time compare; rate limit; tests.
**Out of scope:** none adjacent.
**Technical notes:** Consumes the THR limiter.
**Definition of done:** as standard.
**Dependencies:** THR-2.

---

### Epic: `EDG`

---

**Title:** [EDG-1] Remove the public backend port binding
**Epic:** `EDG`
**Problem / context:** INFRA-01. Staging and production compose publish the backend on `0.0.0.0:3000` (`docker-compose.production.yml:68-69`; `docker-compose.staging.yml:73-74`), bypassing the Nginx edge — the reachability path that makes API-02/API-03/RL-02 internet-exploitable.
**User story:** As the platform operator, I want the backend reachable only through the edge so that every request passes the edge's controls.
**Acceptance criteria:**
- *Given* both compose files, *when* deployed, *then* the backend has `expose:` only — no `ports:` mapping.
- *Given* the host's public interface, *when* port 3000 is probed, *then* nothing answers.
- *Given* the edge, *when* proxying, *then* app traffic works unchanged.
**In scope:** Both compose files; a deploy smoke check for the closed port.
**Out of scope:** Edge deny rules (EDG-3); dev compose bindings (BLG/INFRA-07).
**Technical notes:** Quick win; verify the edge resolves the backend by service name on the compose network.
**Definition of done:** as standard, plus port probe evidence from staging.
**Dependencies:** none.

---

**Title:** [EDG-2] Disable Swagger in production; token-gate metrics
**Epic:** `EDG`
**Problem / context:** API-02, API-03. OpenAPI spec + Scalar UI mount unauthenticated (`swagger.config.ts:53-59, 67-80`; `bootstrap.ts:259`) including the full Better Auth surface; `/api/v1/metrics` is `@AllowAnonymous()` (`metrics.controller.ts:7-17`).
**User story:** As the platform operator, I want docs absent and metrics token-gated in production so that the API surface and operational data are not public reconnaissance.
**Acceptance criteria:**
- *Given* production, *when* booting, *then* `setupSwagger` is skipped and `/docs` + `/spec.json` return 404 from the app itself.
- *Given* `/api/v1/metrics`, *when* called without `Authorization: Bearer ${METRICS_SCRAPE_TOKEN}`, *then* 401; with it, metrics return.
- *Given* non-production, *when* booting, *then* docs still mount for developers.
**In scope:** Env-gated Swagger; scrape-token guard on metrics + env var; tests.
**Out of scope:** Edge-level deny for the same paths (EDG-3 — defense in depth, both land).
**Technical notes:** Gate via validated env per convention. Add `METRICS_SCRAPE_TOKEN` to the env schema (coordinates with CFG-7's compose contract).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [EDG-3] Consolidated Nginx edge hardening and deny rules
**Epic:** `EDG`
**Problem / context:** API-08, API-11, INFRA-04, RL-08 (one consolidated change per the audit). The edge has no `limit_req`/`limit_conn`, no `client_max_body_size`, no `server_tokens off`, and the blanket `/api/:path*` rewrite exposes metrics/docs/internal routes (`docker/nginx/staging-edge.conf:18-51`; `next.config.ts:29-36`).
**User story:** As the platform operator, I want the edge to deny internal paths, bound request rates and body sizes, and hide server tokens so that the single public reach path enforces the platform's outer limits.
**Acceptance criteria:**
- *Given* `/api/v1/(metrics|docs|spec.json|internal/.*)`, *when* requested from outside, *then* the edge returns 403/404 before the app sees it (including via the Next rewrite).
- *Given* the edge config, *when* deployed, *then* `server_tokens off`, `client_max_body_size` (reconciled with FIL-5's largest legitimate route), and `limit_req_zone`+`limit_req` on auth-class paths are active.
- *Given* a request past `limit_req`, *when* sent, *then* 429 from the edge.
- *Given* legitimate uploads at the configured max size, *when* sent, *then* they pass.
**In scope:** One edge-config change covering all four findings; a `production-edge.conf` is NOT created here (INFRA-06 is backlog) but the deny/limit block is shared so it applies wherever mounted; curl-based deploy checks.
**Out of scope:** App-level rate limiting (THR-1..3); security headers (EDG-4); per-route multer (FIL-5).
**Technical notes:** Owns `client_max_body_size` per the cross-epic rule — FIL-5 must match it. Internal AI routes (API-11) stay shared-token-protected in-app *and* edge-denied.
**Definition of done:** as standard, plus staging curl evidence for each denied path.
**Dependencies:** EDG-1.

---

**Title:** [EDG-4] Security headers on web and backend responses
**Epic:** `EDG`
**Problem / context:** API-01. Zero security headers anywhere (`next.config.ts:16-85`; `bootstrap.ts:235-268`; edge conf): no CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy.
**User story:** As a user of the platform, I want standard browser protections asserted on every response so that framing, sniffing, and mixed-content classes of attack are cut off.
**Acceptance criteria:**
- *Given* any web response, *when* inspected, *then* it carries CSP (report-only first, then enforced after a burn-in with zero violations), HSTS, `X-Frame-Options: DENY` (or frame-ancestors), `X-Content-Type-Options: nosniff`, Referrer-Policy, Permissions-Policy.
- *Given* any backend API response, *when* inspected, *then* helmet's baseline headers are present.
- *Given* the LiveKit/embed surfaces, *when* CSP enforces, *then* required origins are allowlisted and sessions still function (e2e).
**In scope:** `headers()` block in `next.config.ts`; helmet in `bootstrap.ts`; CSP report-only rollout plan; e2e checks.
**Out of scope:** HSTS at the load balancer (residual, cloud-side).
**Technical notes:** CSP is the only risky piece — report-only burn-in avoids breaking notarisation sessions.
**Definition of done:** as standard, plus enforced-CSP flip recorded after burn-in.
**Dependencies:** none.

---

**Title:** [EDG-5] Validate CORS origin lists
**Epic:** `EDG`
**Problem / context:** API-04 (🟠). Origins are split from env with no empty/wildcard rejection (`app.config.ts:35-38`).
**User story:** As the platform operator, I want malformed origin config to fail loudly so that a stray comma or `*` can never widen CORS.
**Acceptance criteria:**
- *Given* the parsed origin list, *when* it contains an empty string, `*`, or a non-https origin in production, *then* boot fails with a clear error.
- *Given* a valid list, *when* parsed, *then* entries are trimmed and behaviour is unchanged.
**In scope:** Validation + filtering in config; tests.
**Out of scope:** The allowlist mechanism itself (correct per audit Area 7).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [EDG-6] Fail-closed, exact-match proxy MFA gate
**Epic:** `EDG`
**Problem / context:** API-05 (🟠). The web proxy's MFA gate fails open and `isAllowedPath` uses `startsWith` (`proxy-app-gates.ts:15-29, 109-136`) — same bug class as AUTH-03, different layer.
**User story:** As the platform operator, I want the proxy gate to allow only exact-matched paths and deny on error so that the client-side gate can't be widened by prefix tricks.
**Acceptance criteria:**
- *Given* the allowlist, *when* matched, *then* comparison is exact (or exact-prefix with terminator), never bare `startsWith`.
- *Given* a gate evaluation error, *when* it occurs, *then* the request is denied, relying on the fixed server guard (ATH-3) as authority.
- *Given* the AUTH-03-style bypass inputs, *when* replayed against the proxy, *then* they are denied (shared regression suite with ATH-3).
**In scope:** Matching + fail-closed change; tests.
**Out of scope:** Server-side guard (ATH-3).
**Technical notes:** **Flow C** applies at this layer too.
**Definition of done:** as standard.
**Dependencies:** ATH-3.

---

**Title:** [EDG-7] Minimal public health response
**Epic:** `EDG`
**Problem / context:** API-06 (🟠). `/health` returns version, uptime and environment unauthenticated (`health.service.ts:15-23`).
**User story:** As the platform operator, I want the public probe to reveal only liveness so that version/environment intel isn't free.
**Acceptance criteria:**
- *Given* the public probe, *when* called, *then* it returns `{status, timestamp}` only.
- *Given* internal monitoring, *when* it needs detail, *then* a token-gated or internal-only detailed endpoint provides it.
- *Given* compose healthchecks, *when* the change lands, *then* they still pass.
**In scope:** Response slimming; detailed variant gating; healthcheck compatibility.
**Out of scope:** Edge healthcheck target (BLG/INFRA-08).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [EDG-8] Whitelist error `details` keys in production
**Epic:** `EDG`
**Problem / context:** API-07 (🟠). `http-exception.filter.ts:41-55` echoes arbitrary non-standard exception keys to clients.
**User story:** As the platform operator, I want production error bodies limited to known-safe keys so that internal context can't leak through exception shapes.
**Acceptance criteria:**
- *Given* production, *when* an exception serializes, *then* only whitelisted keys (`message`, `code`, validation issues) are echoed.
- *Given* development, *when* serializing, *then* full detail remains for debugging.
- *Given* existing clients, *when* handling errors, *then* the whitelisted shape is sufficient (verify against frontend error handling).
**In scope:** Key whitelist in the filter; tests.
**Out of scope:** none adjacent (no stack traces leak today — audit positive assurance).
**Definition of done:** as standard.
**Dependencies:** none.

---

### Epic: `THR`

---

**Title:** [THR-1] Configure Better Auth rate limiting
**Epic:** `THR`
**Problem / context:** RL-01. No `rateLimit` block anywhere (`packages/auth/src/config.ts:352-472`; `auth.config.ts:22-36`); the versioned mount registers before Nest guards so nothing else covers it.
**User story:** As the platform operator, I want explicit per-path rate limits on the auth surface so that credential stuffing and signup abuse are bounded in-repo, not by library defaults we don't control.
**Acceptance criteria:**
- *Given* the config, *when* deployed, *then* an explicit `rateLimit` block exists with per-path rules for sign-in, sign-up, password reset, and verification sends.
- *Given* requests past a rule, *when* sent, *then* 429 with a Retry-After.
- *Given* normal usage patterns, *when* exercised in e2e, *then* no legitimate flow trips a limit.
**In scope:** Explicit `rateLimit` config with documented thresholds; storage backed by Redis; tests.
**Out of scope:** Nest-side limiter changes (THR-3); IP derivation (THR-2 — land first for IP-keyed rules).
**Technical notes:** Shared config file — ownership rule; land after CFG-1 or coordinate.
**Definition of done:** as standard.
**Dependencies:** THR-2.

---

**Title:** [THR-2] Correct client-IP derivation; bound trust proxy
**Epic:** `THR`
**Problem / context:** RL-02. `getClientIp` trusts the leftmost `X-Forwarded-For` value (`client-ip.ts:4-13`) and `trust proxy: true` is unbounded (`bootstrap.ts:265`) — one header bypasses every IP-keyed limit.
**User story:** As the platform operator, I want the client IP taken from the right-hand trusted hop so that a spoofed header cannot launder rate limits or audit attribution.
**Acceptance criteria:**
- *Given* `trust proxy: 1` and a request through the edge, *when* IP is derived, *then* it is the edge-observed peer (right-hand hop), not any client-supplied left value.
- *Given* a request with a forged `X-Forwarded-For` prefix, *when* limits key on IP, *then* the forged value has no effect (regression test).
- *Given* audit rows and logs using client IP, *when* written, *then* they use the corrected derivation.
**In scope:** `getClientIp` rewrite; `trust proxy: 1`; sweep of IP consumers; tests.
**Out of scope:** The limits themselves (THR-1, THR-4..7).
**Technical notes:** Prerequisite for every IP-keyed limit — that's why it sits early in the build order. Assumes exactly one trusted hop (the edge, guaranteed by EDG-1).
**Definition of done:** as standard.
**Dependencies:** EDG-1.

---

**Title:** [THR-3] Fail-closed mode for auth-class rate limits
**Epic:** `THR`
**Problem / context:** RL-04. On Redis failure the limiter silently falls back to per-process memory (`sliding-window-rate-limit.service.ts:40-59`), multiplying effective limits by replica count exactly when under stress.
**User story:** As the platform operator, I want security-critical limits to deny when the limiter's backend is down so that an attacker can't turn a Redis outage into an unlimited window.
**Acceptance criteria:**
- *Given* a limit configured `failClosed: true`, *when* Redis errors, *then* the request is denied (429/503) and the outage is logged loudly.
- *Given* a convenience limit without the flag, *when* Redis errors, *then* current memory fallback behaviour continues.
- *Given* ATH-4's OTP limit and THR-1's auth rules, *when* wired, *then* they set `failClosed: true`.
**In scope:** `failClosed` option; wiring on auth-class consumers; fault-injection test.
**Out of scope:** Memory-map eviction (BLG/RL-10).
**Technical notes:** THR owns the limiter (cross-epic rule); consumers only pass options.
**Definition of done:** as standard.
**Dependencies:** none (consumers wire after).

---

**Title:** [THR-4] Throttle anonymous ticket and sales-lead submissions
**Epic:** `THR`
**Problem / context:** RL-05 (🟠). Anonymous submit endpoints are unthrottled (`tickets.controller.ts:28-34`; `sales-leads.controller.ts:14-20`).
**User story:** As the platform operator, I want anonymous submissions capped per IP+email so that the endpoints can't be used for spam or database flooding.
**Acceptance criteria:**
- *Given* either endpoint, *when* an IP+email pair exceeds 5/hour, *then* 429.
- *Given* distinct legitimate submitters behind one NAT, *when* under the cap, *then* submissions succeed.
- *Given* a throttle event, *when* it fires, *then* it is logged with the corrected client IP.
**In scope:** Limiter on both endpoints keyed IP+email; tests.
**Out of scope:** Read-side guarding (ATH-7).
**Technical notes:** Depends on THR-2 for meaningful IP keys.
**Definition of done:** as standard.
**Dependencies:** THR-2.

---

**Title:** [THR-5] Cap session guest invites
**Epic:** `THR`
**Problem / context:** RL-06 (🟠). `inviteSessionGuest` mails arbitrary recipients unthrottled (`sessions.controller.ts:177-184`; `sessions.service.ts:889-960`) — an open relay for phishing-adjacent mail.
**User story:** As the platform operator, I want guest invites bounded per notary and per appointment so that the invite mailer cannot be abused as a spam channel.
**Acceptance criteria:**
- *Given* an inviter, *when* they exceed the hourly per-user cap, *then* 429 and the event is audited.
- *Given* an appointment, *when* its total invite ceiling is reached, *then* further invites are rejected with a clear message.
- *Given* normal appointments (few guests), *when* invited, *then* behaviour is unchanged.
**In scope:** Per-user hourly limit + per-appointment ceiling; tests.
**Out of scope:** Invite-token hardening (correct already per audit Area 1).
**Definition of done:** as standard.
**Dependencies:** THR-2.

---

**Title:** [THR-6] Per-socket event throttle on the realtime gateway
**Epic:** `THR`
**Problem / context:** RL-07 (🟠). No per-socket event throttle on `events.gateway.ts:137-315` — one authenticated socket can flood the gateway.
**User story:** As the platform operator, I want each socket's event rate bounded so that a single client cannot degrade realtime sessions for everyone.
**Acceptance criteria:**
- *Given* a socket exceeding the token-bucket rate, *when* it emits, *then* excess events are dropped/rejected and repeated abuse disconnects the socket with an audit entry.
- *Given* normal session event rates, *when* exercised in e2e, *then* no legitimate event is dropped.
**In scope:** Per-socket token bucket in the gateway; disconnect policy; tests.
**Out of scope:** Per-process notice maps (BLG/RT-01).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [THR-7] Throttle KYC transaction starts
**Epic:** `THR`
**Problem / context:** RL-09 (🟠). KYC transaction start is unthrottled (onboarding/hyperverge) — each start incurs real provider cost.
**User story:** As the platform operator, I want KYC starts capped per user so that provider spend can't be run up by a scripted client.
**Acceptance criteria:**
- *Given* a user starting a 6th KYC transaction within an hour, *when* requested, *then* 429 with guidance, audited.
- *Given* legitimate retries under the cap, *when* started, *then* they proceed.
**In scope:** Per-user 5/hour limit on the start endpoint; tests.
**Out of scope:** Hyperverge webhook handling (correct per audit Area 9).
**Definition of done:** as standard.
**Dependencies:** THR-2.

---

### Epic: `FIL`

---

**Title:** [FIL-1] ClamAV scan worker, status lifecycle, and backfill
**Epic:** `FIL`
**Problem / context:** FILE-01 part 1 (PRD decision #3: real scanner). `virusScanStatus` is written `"pending"` on every upload (`files.service.ts:189`; `schema.ts:320-324`) and nothing ever scans — a designed pipeline never wired up.
**User story:** As a notary reviewing client documents, I want every uploaded file actually scanned so that the review queue does not deliver malware to my machine.
**Acceptance criteria:**
- *Given* an upload, *when* stored, *then* a scan job is enqueued and the worker transitions status `pending → clean | infected | error` per the Flow B state machine.
- *Given* an EICAR test file, *when* uploaded in e2e, *then* status becomes `infected` and the owner is notified.
- *Given* a scan error, *when* retries are exhausted, *then* status is `error` and an operator alert fires.
- *Given* all pre-existing rows, *when* the backfill migration runs, *then* their status is `skipped` (recorded, distinguishable from `clean`).
- *Given* the worker container, *when* deployed, *then* it runs non-root with a healthcheck in staging and production compose.
**In scope:** ClamAV container + worker (queue consumer streaming from storage); status transitions; retry policy; backfill migration; compose wiring; EICAR e2e.
**Out of scope:** Serve-path enforcement (FIL-2 — deliberately after backfill); MIME sniffing (FIL-4).
**Technical notes:** **Flow B.** New compose service follows INFRA hardening conventions (non-root, healthcheck, resource limits). Definition updates in `schema.ts` if new statuses needed.
**Definition of done:** as standard, plus EICAR evidence from staging.
**Dependencies:** none (must precede FIL-2).

---

**Title:** [FIL-2] Enforce scan status on every serve path
**Epic:** `FIL`
**Problem / context:** FILE-01 part 2. No serve path reads `virusScanStatus` — the control exists but is unenforced at the point of use (the audit's systemic pattern).
**User story:** As any user downloading a file, I want serving gated on scan status so that `infected`, `error`, and not-yet-scanned files are never delivered.
**Acceptance criteria:**
- *Given* the shared predicates `getActiveRecordForUser` / `getActiveRecordForTenant`, *when* resolving a file, *then* only `clean | skipped` are servable; `pending`, `infected`, `error` return 403/423 with a clear reason.
- *Given* a `pending` file, *when* requested, *then* the response indicates scanning-in-progress (retryable), and flips to servable when the worker marks it `clean`.
- *Given* every serve route (signed URL, stream, buffer, pipe), *when* exercised in tests, *then* the gate applies — including the `…ById` paths once FIL-3 lands.
- *Given* an `infected` file, *when* its owner views it, *then* they see the blocked state; it never reaches a notary queue.
**In scope:** Gate in the shared predicates only (no per-caller checks); route coverage tests; UX for blocked/pending states.
**Out of scope:** The worker (FIL-1); ownership boundary (FIL-3).
**Technical notes:** **Flow B.** FIL-2's predicate signature is the contract later FIL tickets extend (cross-epic rule).
**Definition of done:** as standard.
**Dependencies:** FIL-1 (worker + backfill must exist or all files block).

---

**Title:** [FIL-3] Trusted-caller boundary on the ownership-skipping `…ById` methods
**Epic:** `FIL`
**Problem / context:** FILE-02. Four methods (`getSignedDownloadUrlById`, `openDownloadStreamById`, `readStoredFileBuffer`, `pipeStoredFileToResponse` — `files.service.ts:633-649, 674-684, 795-802, 804-818`) skip the ownership predicate; safety depends on every caller remembering to check.
**User story:** As the platform operator, I want unchecked file access to be impossible to call by accident so that a future endpoint cannot silently serve other tenants' documents.
**Acceptance criteria:**
- *Given* the four methods, *when* renamed `…Unchecked` and requiring a `TrustedInternalCaller` marker argument, *then* every legitimate internal call site is updated and compiles.
- *Given* a new call without the marker (or from outside the whitelist), *when* linted/type-checked, *then* CI fails.
- *Given* every HTTP-reachable file route, *when* audited in tests, *then* it resolves through the checked predicate (which now also carries FIL-2's scan gate).
**In scope:** Rename + marker type; lint rule; call-site sweep; route coverage test.
**Out of scope:** The predicate internals (FIL-2).
**Technical notes:** Marker-arg + lint is compile-time enforcement of the convention in DOMAIN-MODEL.md.
**Definition of done:** as standard.
**Dependencies:** FIL-2.

---

**Title:** [FIL-4] Content-sniff MIME validation on upload
**Epic:** `FIL`
**Problem / context:** FILE-03 (🟠). Bucket MIME rules trust the client-declared Content-Type only (`file-buckets.ts:76-103`; `files.service.ts:150-151`).
**User story:** As the platform operator, I want file types verified from leading bytes so that a renamed executable cannot enter a document bucket as a "PDF".
**Acceptance criteria:**
- *Given* an upload, *when* validated, *then* magic bytes are sniffed and cross-checked against the declared type and the bucket's allowlist; mismatch → 415.
- *Given* legitimate files of every allowed type, *when* uploaded in tests, *then* they pass.
- *Given* a polyglot/mismatch corpus, *when* uploaded, *then* rejections are logged.
**In scope:** Streaming-safe sniff (first chunk) integrated with existing SHA-256 streaming; per-bucket verified-type matrix; tests.
**Out of scope:** Size ceilings (FIL-5); scanning (FIL-1).
**Definition of done:** as standard.
**Dependencies:** FIL-2 (predicate contract).

---

**Title:** [FIL-5] Size ceilings — buffer re-check and per-route upload limits
**Epic:** `FIL`
**Problem / context:** FILE-04 + FILE-05 (🟠). `readStoredFileBuffer` buffers whole objects with no ceiling (`files.service.ts:795-802`), and one 4 GB multer cap covers all routes (`files.controller.ts:36-48`; `file-buckets.ts:46-52`).
**User story:** As the platform operator, I want per-route upload caps and a hard in-memory buffering ceiling so that one oversized object cannot OOM a backend replica.
**Acceptance criteria:**
- *Given* `readStoredFileBufferUnchecked`, *when* called, *then* it re-checks `sizeBytes` against a hard ceiling before buffering and refuses above it (callers stream instead).
- *Given* each upload route, *when* configured, *then* multer limits match that route's bucket's realistic maximum, not a global 4 GB.
- *Given* EDG-3's `client_max_body_size`, *when* compared, *then* the largest per-route limit and the edge limit agree (documented in both places).
- *Given* an oversize upload, *when* sent, *then* it is rejected at the earliest layer with a clear error.
**In scope:** Buffer ceiling; per-route multer config; reconciliation note with EDG-3; tests.
**Out of scope:** Zip-bomb defences (already correct — audit Area 5).
**Definition of done:** as standard.
**Dependencies:** FIL-3 (renamed method), EDG-3 (limit reconciliation).

---

### Epic: `CFG`

---

**Title:** [CFG-1] Strong auth secret and always-on env validation
**Epic:** `CFG`
**Problem / context:** SEC-01 + SEC-02. `BETTER_AUTH_SECRET: z.string()` has no minimum and `.env.example:27` ships a usable weak default; `skipValidation: !!process.env.CI` disables **all** env validation whenever `CI` is set (`env.config.ts:48, 482`; `packages/auth/src/config.ts:23, 39`; `apps/web/env.ts:102`).
**User story:** As the platform operator, I want weak or placeholder secrets to fail boot and validation to be un-skippable outside lint-only lifecycles so that a copied example file can never run production.
**Acceptance criteria:**
- *Given* the schema, *when* `BETTER_AUTH_SECRET` is under 32 chars or matches known placeholders, *then* validation fails with a generation hint (`openssl rand -base64 48`).
- *Given* `.env.example`, *when* read, *then* the value is blank with the generation comment.
- *Given* CI or any environment, *when* the app actually boots, *then* validation runs; skip is gated on `npm_lifecycle_event` (build/lint) only — `CI` alone never skips.
- *Given* all three validator files, *when* changed, *then* the same rule applies consistently.
**In scope:** `.min(32)` + placeholder refine; example blanking; skip-condition fix across the three files; tests.
**Out of scope:** Cookie security (ATH-5).
**Technical notes:** Coordinate rotation: environments running the example value must rotate before deploy. Shared config file ownership rule applies.
**Definition of done:** as standard, plus rotation confirmed.
**Dependencies:** none.

---

**Title:** [CFG-2] Remove unpinned postinstall remote code execution
**Epic:** `CFG`
**Problem / context:** DEP-01. `postinstall` runs `pnpm dlx sherif@latest` (`package.json:34-35`) — unpinned remote code on every install across dev machines, CI, and Docker builds.
**User story:** As the platform operator, I want no unpinned remote code in install lifecycles so that a compromised upstream release cannot execute in every environment automatically.
**Acceptance criteria:**
- *Given* `package.json`, *when* installed, *then* no postinstall runs sherif; the check moves to an explicit CI step pinned to an exact version.
- *Given* the CI step, *when* it runs, *then* sherif's monorepo checks still gate merges.
- *Given* Docker builds, *when* run, *then* install completes without network access to sherif.
**In scope:** Pin + relocate to CI; verify install paths.
**Out of scope:** Action SHA-pinning (CFG-4).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [CFG-3] Hard-disable exam dev-assist in production
**Epic:** `CFG`
**Problem / context:** SEC-04 (🟠). `CERT_EXAM_DEV_ASSIST=true` enables perfect-score submission in production (`cert-exam.service.ts:776-784`) — a flag away from fraudulent notary certification.
**User story:** As the platform operator, I want the exam assist impossible in production regardless of flags so that certification integrity cannot be toggled off.
**Acceptance criteria:**
- *Given* production, *when* the assist path is invoked with the flag set, *then* it throws FORBIDDEN unconditionally (`NODE_ENV` check inside the service, not only config).
- *Given* development, *when* the flag is set, *then* the assist still works for testing.
**In scope:** Hard env assertion at the call site; test.
**Out of scope:** Other dev toggles (BLG/RT-02, AUTH-15).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [CFG-4] SHA-pin third-party GitHub Actions
**Epic:** `CFG`
**Problem / context:** DEP-03 (🟠). Third-party actions are tag-pinned (`.github/workflows/*.yml`); tags are mutable, so a compromised action repo executes in CI with repo permissions.
**User story:** As the platform operator, I want every third-party action pinned to a full commit SHA so that CI runs only reviewed code.
**Acceptance criteria:**
- *Given* every workflow, *when* reviewed, *then* each third-party action uses a full 40-char SHA with a version comment.
- *Given* Dependabot/Renovate config, *when* present, *then* it is set to update SHAs so pins don't rot.
- *Given* all workflows, *when* run post-change, *then* they pass unchanged.
**In scope:** Pin sweep; update automation config.
**Out of scope:** Job permission narrowing (BLG/SEC-06).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [CFG-5] Dependency advisory scans in CI; Python dependency refresh
**Epic:** `CFG`
**Problem / context:** DEP-04 (🟠) + the audit's explicit open gap: `pnpm audit` and `pip-audit` were never run. Python pins are exact but early-2025; pymupdf parses untrusted PDFs.
**User story:** As the platform operator, I want advisory scans gating CI and the PDF-parsing dependencies current so that known CVEs in untrusted-input parsers can't sit unnoticed.
**Acceptance criteria:**
- *Given* CI, *when* it runs, *then* `pnpm audit --prod` and `pip-audit` execute; new high/critical advisories fail the build (documented allowlist for accepted risks).
- *Given* `apps/ai-service/requirements.txt`, *when* refreshed, *then* pymupdf, fastapi and openai are at current patched versions and the service's tests pass.
- *Given* the first scan results, *when* triaged, *then* findings are filed as follow-ups.
**In scope:** Two CI steps; Python refresh; triage of the first run.
**Out of scope:** Drizzle beta decision (BLG/DEP-02).
**Definition of done:** as standard, plus first-scan triage recorded.
**Dependencies:** CFG-2 (clean install lifecycle first).

---

**Title:** [CFG-6] Harden the ai-service container
**Epic:** `CFG`
**Problem / context:** INFRA-02 (🟠). `apps/ai-service/Dockerfile` runs as root, has no healthcheck, and the base image is tag-pinned only — the one container of five that breaks the repo's own good pattern, and it parses untrusted PDFs.
**User story:** As the platform operator, I want the PDF-parsing service running non-root with a digest-pinned base and a healthcheck so that a parser exploit lands in the least-privileged place.
**Acceptance criteria:**
- *Given* the image, *when* built, *then* it creates and switches to a non-root user and the base image is digest-pinned.
- *Given* compose, *when* deployed, *then* the service has a healthcheck and `depends_on` consumers use `condition: service_healthy`.
- *Given* the service, *when* processing its test corpus, *then* functionality is unchanged.
**In scope:** Dockerfile changes; compose healthcheck; smoke tests.
**Out of scope:** node_modules pruning in other images (BLG/INFRA-05).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [CFG-7] Complete the production compose environment contract
**Epic:** `CFG`
**Problem / context:** INFRA-03 (🟠). `docker-compose.production.yml:72-105` omits required `S3_*` vars and `COMPLIANCE_EXPORT_SIGNING_KEY` — production either boots misconfigured or depends on undocumented host state.
**User story:** As the platform operator, I want every required production variable declared in compose (or explicitly documented as host-provided) so that a deploy can't silently run without compliance signing.
**Acceptance criteria:**
- *Given* the production compose file, *when* compared to the env schema, *then* every required variable is either passed through or listed in a documented host-`.env` contract.
- *Given* `COMPLIANCE_EXPORT_SIGNING_KEY` absent, *when* booting production, *then* boot fails (aligns with the PII-09 backlog intent — no silent null signature).
- *Given* a fresh deploy following the runbook, *when* executed, *then* it boots with all vars present.
**In scope:** Compose env wiring; host-env contract doc; schema cross-check test; includes EDG-2's `METRICS_SCRAPE_TOKEN`.
**Out of scope:** Cloud-side secret storage (residual risk).
**Definition of done:** as standard.
**Dependencies:** CFG-1 (validation is the enforcement), EDG-2.

---

### Epic: `PRV`

---

**Title:** [PRV-1] Production guards on sensitive-value logging
**Epic:** `PRV`
**Problem / context:** PII-03 + PII-04 (🟠). `DOCONCHAIN_LOG_SENSITIVE=true` logs full bearer tokens (`doconchain-adapter.service.ts`), and plaintext OTP + email are logged whenever env ≠ production (`email-mfa.service.ts:179`; `email-verification.service.ts:95`) — staging logs included.
**User story:** As the platform operator, I want sensitive logging possible only in development so that staging and production logs can never contain tokens or OTPs.
**Acceptance criteria:**
- *Given* production, *when* `DOCONCHAIN_LOG_SENSITIVE=true`, *then* the flag is refused (sensitive logging stays off) and a warning is emitted.
- *Given* the OTP/email log sites, *when* env is anything but `development`, *then* nothing sensitive is logged.
- *Given* development, *when* debugging, *then* both remain available.
**In scope:** Guard changes at all three sites; a repo sweep for the same `!== "production"` logging pattern; tests.
**Out of scope:** Redaction defaults (already correct — audit Area 10).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [PRV-2] Capture real `targetId` in audit rows
**Epic:** `PRV`
**Problem / context:** PII-05 (🟠). `audit.interceptor.ts:42-53` records only `{path}` and hardcodes `targetId: null` — the audit trail can't answer "who touched this record".
**User story:** As a compliance reviewer, I want audit rows to identify the affected entity so that access reviews can be run per record, not per URL.
**Acceptance criteria:**
- *Given* an audited mutation, *when* the row is written, *then* `targetId` is captured from route params or the response entity.
- *Given* the remediation-wave tickets that audit denials/changes, *when* they emit, *then* their rows carry real target ids (spot-checked in tests).
- *Given* actions with no single target, *when* audited, *then* the convention for composite targets is documented and applied.
**In scope:** Interceptor extraction logic; convention doc; tests over representative routes.
**Out of scope:** The hash-chained compliance log (already correct — Area 10).
**Technical notes:** Land early enough in Wave 2 that later tickets' audit assertions get real ids.
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [PRV-3] Encrypt and mask DocOnChain sub-org secrets
**Epic:** `PRV`
**Problem / context:** HOOK-01 (🟠). Per-sub-org `clientSecret` is plaintext at rest and returned in API responses (`admin.service.ts:1304-1324`).
**User story:** As a user with role `super_admin`, I want integration secrets encrypted at rest and masked in responses, with an audited reveal, so that a DB read or an admin screen-share doesn't leak live credentials.
**Acceptance criteria:**
- *Given* a stored secret, *when* persisted, *then* it is encrypted (app-level, keyed from env/KMS-provided key).
- *Given* API reads, *when* returning config, *then* the secret is masked (`…last4`); an explicit reveal endpoint requires `super_admin` and writes an audit row.
- *Given* existing plaintext rows, *when* migrated, *then* they are encrypted in place.
- *Given* the DocOnChain adapter, *when* using the secret, *then* decryption is server-side only and behaviour is unchanged.
**In scope:** Envelope-encryption helper (first consumer — grows toward PII-01's design); masking; reveal endpoint; migration; tests.
**Out of scope:** Full PII encryption-at-rest (BLG/PII-01 — this ticket's helper is its seed).
**Technical notes:** Shared-service-through-first-consumer: build the helper generically so PII-01 extends rather than rewrites.
**Definition of done:** as standard.
**Dependencies:** CFG-1 (key present + validated).

---

**Title:** [PRV-4] Configurable retention and purge for soft-deleted data (notarial records exempt)
**Epic:** `PRV`
**Problem / context:** PII-02 (elevated from backlog per PRD decision #4). `user-soft-delete.ts:10-13` sets a flag; nothing cascades, nothing purges — deleted users and files persist indefinitely, and file soft-delete never removes the S3 object (absorbs PII-07's mechanism).
**User story:** As the platform operator, I want per-data-class retention windows with an automated purge so that "deleted" eventually means deleted — except notarial records, which are exempt pending legal review.
**Acceptance criteria:**
- *Given* retention config, *when* loaded, *then* classes and windows are explicit: `non_notarial_user_data: 30d`, `notarial_record: exempt` — and the exemption is enforced in code, not convention.
- *Given* the purge cron, *when* it runs, *then* soft-deleted non-notarial rows past their window are hard-purged, associated storage objects are deleted, and each purge writes an audit row.
- *Given* a soft-deleted user, *when* cascade runs, *then* dependent non-notarial rows carry `deletedAt` and enter the retention clock.
- *Given* anything classed notarial, *when* the purge scans, *then* it is skipped and counted in a "held for legal review" report.
- *Given* a dry-run mode, *when* enabled, *then* the cron reports what it would purge without deleting.
**In scope:** Data-class mapping across the schema; cascade; cron with dry-run; storage deletion; audit; the legal-review flag in docs.
**Out of scope:** Encryption at rest (BLG/PII-01); legal determination of notarial retention periods (explicitly deferred to legal — the config accepts a window when they set one).
**Technical notes:** Ship dry-run first; enable destructive mode only after a reviewed dry-run report. This is the one ticket with irreversible effects — verify before execution.
**Definition of done:** as standard, plus reviewed dry-run report before enabling.
**Dependencies:** PRV-2 (audit ids), FIL-2 (predicate awareness of purged files).

---

### Epic: `VAL`

---

**Title:** [VAL-1] Parameterise the raw SQL site
**Epic:** `VAL`
**Problem / context:** INJ-01 (🟠). `appointments.service.ts:592-603` builds `sql.raw` with manual quote escaping — the only non-parameterised site in an otherwise clean injection posture (Area 4).
**User story:** As the platform operator, I want zero manually-escaped SQL so that the injection-free status the audit certified stays true by construction.
**Acceptance criteria:**
- *Given* the site, *when* rewritten, *then* it uses Drizzle `sql` template placeholders with no `sql.raw` on user-influenced input.
- *Given* the query's inputs including quote-bearing strings, *when* run in tests, *then* results are identical to before.
- *Given* CI, *when* linted, *then* a rule flags any new `sql.raw` usage for review.
**In scope:** Rewrite; equivalence tests; lint rule.
**Out of scope:** The request-path DDL (BLG/INJ-04).
**Definition of done:** as standard.
**Dependencies:** none.

---

**Title:** [VAL-2] Bound unbounded string and record inputs
**Epic:** `VAL`
**Problem / context:** INJ-02 + INJ-03 (🟠). Unbounded `z.string()` on ticket concern, sub-org description, appointment city; unbounded `z.record(z.string(), z.unknown())` in legal-templates/onboarding/contract-ai schemas — memory and storage abuse vectors.
**User story:** As the platform operator, I want every free-text and record input bounded so that a single request cannot inflate rows, logs, or AI-prompt payloads arbitrarily.
**Acceptance criteria:**
- *Given* the cited string fields, *when* validated, *then* `.max()` applies (concern 5000, description 2000, city 120) and oversize input → 400.
- *Given* the record schemas, *when* validated, *then* value types are constrained and key count capped; excess → 400.
- *Given* legitimate existing payloads (sampled), *when* replayed, *then* all pass the new bounds.
**In scope:** Schema bounds across the cited files; a sweep for other unbounded `z.string()`/`z.record` on user input; tests.
**Out of scope:** Multer/body-size limits (FIL-5, EDG-3).
**Definition of done:** as standard.
**Dependencies:** none.

---

## Appendix — 🟡 Hardening backlog (epic `BLG`; titles + finding IDs, per scope decision)

Track as issues; promote to full tickets when scheduled.

| Key | Finding | Title |
|---|---|---|
| BLG-1 | AUTH-12 | Use `randomUUID()` for liveness transaction ids |
| BLG-2 | AUTH-14 | Throw when OTP pepper secret is absent |
| BLG-3 | AUTH-15 | Gate `X-Mock-Scenario` handling to non-production |
| BLG-4 | RL-10 | Prune limiter memory map; `randomUUID()` ZSET members |
| BLG-5 | INJ-04 | Move request-path `ALTER TABLE` into a migration |
| BLG-6 | INJ-05 | Pass document password via stdin/`@file`, not argv |
| BLG-7 | INJ-06 | Allowlist fields on the third-party geo payload |
| BLG-8 | INJ-07 | Prefer `execFileSync` in dev bootstrap |
| BLG-9 | FILE-06 | Disk adapter: throw from `getSignedGetUrl` instead of fake URL |
| BLG-10 | FILE-07 | `mkdtemp` with `0o700` for conversion temp dirs |
| BLG-11 | PII-01 | Application-level PII encryption at rest — **start design now** (extends PRV-3's helper; audit open gap #2) |
| BLG-12 | PII-08 | Stream-and-discard the KYC reference face image |
| BLG-13 | PII-09 | Throw when compliance signing key unset (partly enforced by CFG-7) |
| BLG-14 | HOOK-04 | (closed by PMT-1) |
| BLG-15 | LOGIC-04 | Move sync cooldown/in-flight maps to Redis |
| BLG-16 | PAY-05 | Make admin retake-grant insert + audit atomic |
| BLG-17 | API-09 | Deliver `X-Qlegal-Document-Password` out-of-band |
| BLG-18 | API-10 | Server-side legal-draft storage; clear on sign-out |
| BLG-19 | API-11 | (edge deny delivered by EDG-3; in-app token stays) |
| BLG-20 | RT-01 | Move `activeRecordingNotices` to Redis |
| BLG-21 | RT-02 | `NODE_ENV` assertion on `LOAD_TEST_MODE` mock tokens |
| BLG-22 | SEC-05 | Enumerate dev-compose env vars instead of `env_file` |
| BLG-23 | SEC-06 | Split PR-commenting into a minimal-permission CI job |
| BLG-24 | DEP-02 | Decide: stable Drizzle release or documented beta acceptance |
| BLG-25 | DEP-05 | Move the TLPE probe script under a gitignored path |
| BLG-26 | INFRA-05 | `--prod` install in runner stages (drop devDependencies) |
| BLG-27 | INFRA-06 | Dedicated `production-edge.conf` |
| BLG-28 | INFRA-07 | Bind dev-compose ports to `127.0.0.1` |
| BLG-29 | INFRA-08 | Edge healthcheck against `/healthz`, not `nginx -t` |

---

**How a developer uses this package:** open your assigned ticket → build from its acceptance criteria (the exploit-regression criterion is the definition of "fixed") → consult DOMAIN-MODEL.md for control names, Flow A/B/C, state machines and ownership rules, and PRD.md for constraints and recorded decisions when unsure.
