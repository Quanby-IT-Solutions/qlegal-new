# SEC-2 — Authentication, session, MFA, OAuth and invite-token audit

**Pass:** P1 / Area 1  
**Method:** exhaustive, read-only static analysis of the current repository  
**Date:** 2026-08-10  
**Release result:** **No-go.** Three High findings remain open. Under the audit rubric, Critical and High findings block release.

## Scope and method

This pass traced Better Auth configuration, session creation and invalidation, email MFA, email-verification OTPs, OAuth and SSO callbacks, post-auth navigation, booking invites, session-room guest invites, commission-hearing opposition access, and development operator bootstrap. Each OTP path was assessed for entropy, storage, expiry, resend controls, failed-attempt controls, replay, and bypass. Each bearer-token path was assessed for entropy, expiry, storage, recipient binding, rotation, and single use.

The review was static only. Better Auth's OAuth state validation, default `HttpOnly`/`SameSite` attributes, password-change session revocation, and concurrent-session APIs must be confirmed with runtime tests against the pinned dependency before G2 sign-off.

## Findings

| ID | Severity | Issue | Primary evidence | Local remediation | G2 Criterion 4 topic |
| --- | --- | --- | --- | --- | --- |
| QL-AUTHN-001 | **High** | An MFA-pending user can disable MFA and mark every session verified | `email-verified.guard.ts:19-23,39`; `email-mfa.controller.ts:79-85`; `email-mfa.service.ts:296-314` | Exempt only status/request/verify endpoints; require completed MFA or a recovery challenge to change the preference; revoke or step-up other sessions | Cookie/CORS/auth configuration |
| QL-AUTHN-002 | **High** | Admin sessions can be stamped MFA-verified without a second factor | `email-mfa.http.controller.ts:11-20`; `email-mfa.service.ts:214-233` | Remove the deployed shortcut or require a genuine second-factor/server-held bootstrap proof | Cookie/CORS/auth configuration |
| QL-AUTHN-003 | **High** | Six-digit OTP verification has no failed-attempt limit, lockout, or distributed verify throttle | `email-mfa.service.ts:236-266`; `email-verification.service.ts:145-176` | Atomically cap attempts per challenge and add user+IP distributed limits | Appropriate rate limits |
| QL-AUTHN-004 | Medium | New users are unconditionally marked email-verified, bypassing the custom verification flow | `packages/auth/src/config.ts:215-232,256-259`; `email-verification.service.ts:52-59,145-148` | Create password users unverified and mark verified only after OTP consumption; handle provider-verified OAuth email explicitly | Cookie/CORS/auth configuration |
| QL-AUTHN-005 | Medium | Production can explicitly disable Secure cookies when optional `BETTER_AUTH_URL` is absent; auth secret strength is not validated | `packages/auth/src/config.ts:23-32,173-200,269,276-284` | Require an HTTPS production URL, force Secure in production, normalize origins, and require a strong secret of at least 32 characters | Secrets; cookie/CORS/auth configuration |
| QL-AUTHN-006 | Medium | Session guest and opposition bearer tokens are reusable and not bound to a recipient | `sessions.service.ts:319-355,752-771`; `commission-hearings.service.ts:811-835,1128-1166` | Bind to intended user/email and atomically consume on redemption, or establish membership once and invalidate the bearer | PII/access protection |
| QL-AUTHN-007 | Medium | Correct OTP submissions can race because challenge claiming and success mutation are not atomic | `email-mfa.service.ts:243-284`; `email-verification.service.ts:149-194` | Claim with conditional update/delete returning one row inside the transaction; proceed only when exactly one row was claimed | Cookie/CORS/auth configuration |
| QL-AUTHN-008 | Medium | Dev operator bootstrap is protected by a production denylist rather than an explicit local-only enablement | `dev-admin.controller.ts:41-73`; `env.config.ts:12` | Register only behind an explicit local-dev flag/module, fail closed on ambiguous environment, and remove its MFA write | Cookie/CORS/auth configuration |

## Detailed release-blocking findings

### QL-AUTHN-001 — MFA can be disabled before MFA is completed

**Impact.** A user with only the primary Better Auth session—including an attacker who has obtained a password—can turn off the second factor and convert all of that user's sessions into MFA-verified sessions.

**Evidence.** `EmailVerifiedGuard` exempts the entire `/api/v*/email/mfa/*` namespace at `apps/backend/src/shared/guards/email-verified.guard.ts:19-23,39`. The exemption therefore includes `setPreference`, whose handler checks only `session.user.id` at `apps/backend/src/modules/v1/email-mfa/email-mfa.controller.ts:79-85`. When called with `enabled: false`, `EmailMfaService.setPreference` clears the pending challenge and writes `mfaVerifiedAt` to every session belonging to the user at `apps/backend/src/modules/v1/email-mfa/email-mfa.service.ts:296-314`.

**Remediation.** Narrow the guard exemption to the minimum endpoints needed to complete MFA: status, request, and verify. Require a currently MFA-verified session, a fresh OTP, or a separately authenticated recovery flow to disable MFA. Do not mark all sessions verified. Revoke other sessions or require step-up authentication on each one. Add E2E tests proving an MFA-pending session receives 403 from `setPreference` and cannot reach protected application routes.

### QL-AUTHN-002 — role-only admin MFA shortcut

**Impact.** Compromised admin credentials immediately become a fully privileged session without possession of the configured second factor.

**Evidence.** `POST /api/v1/email/mfa/admin-session/verify` takes the primary session identity and calls `markAdminSessionVerified` without an OTP at `apps/backend/src/modules/v1/email-mfa/email-mfa.http.controller.ts:11-20`. The service checks only `platformRole`, then writes `mfaVerifiedAt` at `apps/backend/src/modules/v1/email-mfa/email-mfa.service.ts:214-233`. The namespace-wide guard exemption described in QL-AUTHN-001 makes this route reachable while MFA is pending.

**Remediation.** Remove this controller from deployed builds. If a bootstrap mechanism is operationally necessary, place it behind an explicit local-only feature flag plus a server-held one-time bootstrap proof; it must never accept role membership as proof of a second factor. Add an E2E assertion that a primary-only admin session cannot obtain `mfaVerifiedAt` without completing OTP verification.

### QL-AUTHN-003 — OTP verification permits unbounded guessing

**Impact.** Both six-digit codes can be guessed repeatedly during their five-minute lifetime. Parallel requests materially reduce the protection of the one-million-value code space and undermine both login MFA and email ownership verification.

**Evidence.** Code generation uses CSPRNG-backed `randomInt`, which is sound (`email-mfa.service.ts:23-25`; `email-verification.service.ts:18-21`). Resend timing is enforced, but invalid verification attempts only return `BAD_REQUEST`; neither flow increments an attempt counter, locks the challenge, or invokes a distributed verification limiter (`email-mfa.service.ts:236-266`; `email-verification.service.ts:145-176`). A resend cooldown does not limit guesses against an already-issued code.

**Remediation.** Add challenge-level `failedAttempts` and `lockedAt` state. In one atomic operation, increment attempts and consume/lock the challenge after a small fixed maximum such as five. Apply a Redis-backed limit keyed by both user/session and normalized client IP to both HTTP and oRPC verification surfaces. Use constant-time digest comparison, return a uniform failure response, and test the limit under concurrent attempts and Redis failure behavior.

## Other findings and remediation

### QL-AUTHN-004 — email ownership verification is bypassed

Better Auth's user-create hook writes `emailVerified: true` before insert and repairs it to true afterward (`packages/auth/src/config.ts:215-232`), while built-in verification is disabled (`:256-259`). The custom service consequently short-circuits for normal new users (`email-verification.service.ts:52-59,145-148`). Create email/password users with `emailVerified: false`; transition to true only after a successfully claimed OTP. For OAuth, explicitly trust only a provider claim that the email was verified.

### QL-AUTHN-005 — production cookie and secret validation can fail open

`BETTER_AUTH_URL` is optional; its absence in production yields no base URL, which makes `useSecureCookies` false and explicitly passes that value to Better Auth (`packages/auth/src/config.ts:173-200,276-284`). `BETTER_AUTH_SECRET` accepts any string (`:23`) and trusted origins are split without trimming/filtering (`:269`). Require an HTTPS production URL and force Secure cookies in production. Validate the secret for at least 32 characters and reject placeholders. Normalize and URL-validate every trusted origin and cookie domain. Runtime-confirm `Secure`, `HttpOnly`, `SameSite`, domain, path, and expiry on the actual Set-Cookie header.

### QL-AUTHN-006 — guest and opposition links remain reusable bearers

Session-room guest links use 192-bit random tokens, SHA-256 at rest, and a 48-hour expiry (`sessions.service.ts:752-771`), but successful redemption does not consume the bearer before minting access (`:319-355`). Opposition access similarly uses a 192-bit hashed token with seven-day expiry (`commission-hearings.service.ts:811-835`), and lookup neither consumes it nor binds token redemption to the intended recipient (`:1128-1166`). Bind invitations to the intended account/email and claim them atomically. If the product needs repeat entry, turn the first redemption into durable, scoped membership and invalidate the bearer immediately.

Booking invite links are intentionally directory/booking links rather than access grants. They have 192-bit entropy, SHA-256 storage, seven-day expiry, and rotation (`appointments.service.ts:638-701`); their repeat usability is therefore recorded as intended behavior, not a finding.

### QL-AUTHN-007 — OTP success is raceable

Both verification services read an unconsumed row and compare it before entering a transaction. Email verification conditionally marks the OTP consumed but does not verify an affected row before marking the user verified (`email-verification.service.ts:149-194`). MFA deletes the challenge and then updates the session without checking that this request uniquely claimed it (`email-mfa.service.ts:243-284`). Use a conditional `UPDATE ... WHERE consumed_at IS NULL ... RETURNING` or equivalent delete-returning operation inside the transaction and continue only if exactly one row is returned. Bind the MFA session update to both session and user.

### QL-AUTHN-008 — provisional dev-admin finding reclassified

The provisional QL-AUTHN-001 from the plan is reidentified here as QL-AUTHN-008 and reclassified **Medium**, not Critical. The route is not an unrestricted missing-role check: it rejects `NODE_ENV === "production"`, restricts promotion to two exact seeded email addresses, and updates only the current user/session (`dev-admin.controller.ts:41-73`). The residual risk is deployment misclassification: `NODE_ENV` defaults to development (`apps/backend/src/config/env.config.ts:12`), so a production-like deployment with the wrong value exposes role promotion and an MFA stamp. Register the controller only in an explicit local-development module, fail startup when production identity is ambiguous, and remove the MFA mutation.

## OAuth, redirects, sessions, and positive assurance

**Positive assurance.** The inspected flows consistently use cryptographic randomness rather than predictable identifiers, keep OTP and invite values hashed at rest, apply explicit expiries, bind login-MFA challenges to a session, and reject external post-login destinations. Booking-invite rotation invalidates the prior hash, MFA preference lookup fails closed on database errors, and sign-out clears application query/WebSocket state as well as Better Auth state cookies. These controls are evidenced below; they do not offset the open findings.

- Better Auth owns the Google callback and OAuth state exchange. The application callback page accepts no `redirect_uri` parameter (`apps/web/app/(auth-full)/oauth/callback/page.tsx:1-10`). Runtime verification must still prove state mismatch/replay rejection and exact redirect-URI allowlisting for the pinned library and provider configuration.
- Post-auth navigation rejects non-root-relative and scheme-relative destinations (`apps/web/features/auth/lib/navigate-after-auth.ts:32-35,99-104`; `post-login-redirect.ts:22-29`). The QLearn SSO callback navigates only to fixed `/onboarding` routes (`apps/web/app/(auth)/sso/callback/page.tsx:24-40,57-70`). No application-level open redirect was found.
- Session lifetime is seven days with daily sliding refresh (`packages/auth/src/config.ts:270-275`). Sign-out uses Better Auth, clears client state and WebSocket state (`apps/web/features/auth/api/session.hooks.ts:54-70`), and the auth plugin expires OAuth state cookies on sign-out (`packages/auth/src/config.ts:149-170`). Password-change revocation and concurrent-session management are library-owned and require runtime verification because the repository adds no explicit hook.
- MFA and email-verification codes use `crypto.randomInt`, five-minute expiry, and peppered SHA-256 storage. MFA challenges are session-bound (`email-mfa.service.ts:130-176,243-255`) and successful MFA removes the challenge. The weaknesses are the bypass, missing attempt controls, and race described above—not entropy or plaintext storage.
- Booking, session guest, and opposition tokens use CSPRNG-backed 192-bit values and hashes at rest. Expiry is enforced for booking and opposition tokens (`appointments.service.ts:638-701`; `commission-hearings.service.ts:1128-1166`), and guest-token comparison is constant-time. The remaining guest/opposition weakness is reuse and recipient binding.
- `mfa-requirement.ts` fails closed when the user row or database lookup is unavailable and caches preference only briefly (`packages/auth/src/mfa-requirement.ts:6-33`). The deprecated global kill switch is fixed to false (`packages/auth/src/mfa-gate.ts:1-6`).

## G2 Criterion-4 mapping

| G2 verification topic | SEC-2 evidence/result |
| --- | --- |
| PII access/storage/logging | QL-AUTHN-006 blocks assurance for bearer access links; token material is otherwise hashed at rest |
| Secrets not committed or exposed | QL-AUTHN-005 requires stronger auth-secret validation; this pass did not perform the SEC-6 repository-wide secret scan |
| Cookies, CORS, and deployed auth configuration | QL-AUTHN-001, 002, 004, 005, 007, and 008 remain open; runtime cookie verification is required |
| Appropriate rate limits | QL-AUTHN-003 remains open for both OTP verification paths |
| Dependency vulnerability review | Deferred to SEC-8 / user-supplied dependency audit output |

Because QL-AUTHN-001 through QL-AUTHN-003 are High, the SEC-2 portion of G2 Criterion 4 cannot be signed until they are remediated and regression-tested.
