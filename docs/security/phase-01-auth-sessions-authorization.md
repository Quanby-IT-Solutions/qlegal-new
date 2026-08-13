# Phase 1 — Intermediate Findings: Authentication, Sessions & Authorization/IDOR

**Scope:** Audit Areas 1 & 2. Read-only. No files were modified. All findings below are fixable inside this monorepo.

---

## 1. Executive summary (Phase 1 scope only)

**Provisional verdict for Areas 1–2: NO-GO.** One Critical and six High findings are release blockers, all of them repo-fixable.

The single most serious issue is that a development bootstrap service with hardcoded operator credentials committed to the repository runs unconditionally on every application boot, including production. Beyond that, the MFA implementation has an explicit server-side bypass for the highest-privileged accounts, no brute-force lockout, and a middleware path-matching flaw that lets the global MFA/email-verification guard be skipped by appending a substring to the query string.

### Top 5 risks in this phase

1. **AUTH-01** — `admin@qlegal.local` / `admin12345` and `superadmin@qlegal.local` / `superadmin12345` are created and force-promoted to admin / super_admin on every boot, in every environment.
2. **AUTH-02** — Any operator session can be marked MFA-verified with no OTP by calling one unauthenticated-by-MFA endpoint.
3. **AUTH-03** — The global `EmailVerifiedGuard` (which also enforces MFA) is skipped whenever the request URL contains the substring `/auth/`, including inside the query string.
4. **AUTH-04** — 6-digit OTPs with a 5-minute TTL and no attempt counter, lockout, or verify throttle.
5. **AUTH-06** — `ticket.list` / `ticket.get` return every support ticket (name, email, subject, free-text concern) to any authenticated user.

**Architectural note (context for later phases):** Authorization is not guard-driven for most of the API. Only 12 of the ~43 v1 modules attach `@UseGuards`. Every other oRPC controller resolves a `QlegalSessionContext` in-handler and passes it into the service, which performs ownership scoping. That pattern is implemented consistently and correctly in the controllers I read, but it means there is no fail-closed backstop: a single new handler that forgets to pass the context is an unguarded endpoint. `tickets` is exactly that case.

**External dependency / residual risk (non-blocking, no severity):** Better Auth's internal OAuth state generation and validation, and Google's authorization-server behaviour, are outside this repo. The repo correctly delegates to them.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| AUTH-01 | Critical | 1 | `dev-admin-bootstrap.service.ts:48-93`; `dev-admin.constants.ts:2-9`; `app.module.ts:48` | Hardcoded operator accounts created and force-promoted to admin/super_admin on every boot; no `NODE_ENV` guard | Gate provider + module registration on `NODE_ENV !== "production"`; delete committed passwords | High |
| AUTH-02 | High | 1 | `email-mfa.service.ts:214-234`; `email-mfa.http.controller.ts:11-20`; `email-verified.guard.ts:22` | `POST /api/v1/email/mfa/admin-session/verify` sets `mfaVerifiedAt` with no OTP, for admin/super_admin only | Remove endpoint, or require a verified OTP before marking the session | High |
| AUTH-03 | High | 1,2 | `session-context.middleware.ts:15`; `email-verified.guard.ts:39-47` | `url.includes("/auth/")` matches the query string; session context is skipped, guard then returns true on missing context | Match on pathname prefix only; make the guard fail closed | Medium |
| AUTH-04 | High | 1 | `email-mfa.service.ts:236-290`; `email-verification.service.ts:145-197` | No verify-attempt counter, lockout, or throttle on 6-digit OTP with 5-min TTL | Add `attemptCount` column, cap at 5, invalidate OTP on exhaustion | High |
| AUTH-05 | High | 1 | `packages/auth/src/config.ts:319-326, 349-350, 170-187` | `useSecureCookies` is false in production whenever `BETTER_AUTH_URL` is unset and Google OAuth is disabled | Force `useSecureCookies` from `NODE_ENV`; make the production URL assertion unconditional | High |
| AUTH-06 | High | 2 | `tickets.controller.ts:14-26`; `tickets.service.ts:14-24` | `ticket.list` / `ticket.get` return all tickets with no owner or role filter | Add `@UseGuards(QlegalSessionGuard, RoleGuard)` + `@Roles("admin","super_admin")`, or scope by email | High |
| AUTH-07 | High | 1 | `packages/auth/src/config.ts:369-387, 414` | `emailVerified: true` forced in both create hooks; `requireEmailVerification: false` — email ownership is never proven | Stop forcing the flag; let `EmailVerifiedGuard` gate on real verification | High |
| AUTH-08 | Medium | 2 | `admin.controller.ts:17, 92-101`; `admin.service.ts:355-371` | `updateUserRole` inherits `@Roles("admin","super_admin")`; an admin can promote self/anyone to super_admin | Add `@Roles("super_admin")` override; reject self-targeting | High |
| AUTH-09 | Medium | 1 | `appointments/liveness/callback/page.tsx:39, 69-80` | Open redirect: `location.href = searchParams.get("redirect")` unvalidated (helper exists but unused here) | Route both branches through `safeLobbyRedirect` | High |
| AUTH-10 | Medium | 1 | `admin.service.ts:1380`; `doconchain-invite.service.ts:87-99`; `doconchain-invite.controller.ts:14, 30` | Invite token stored plaintext, no expiry, no single-use, anonymous endpoints | Store SHA-256 hash, add `expiresAt` + `consumedAt`, compare with `timingSafeEqual` | High |
| AUTH-11 | Medium | 1,2 | `packages/auth/src/config.ts:437-442` | No session revocation configured on password change / credential update | Set Better Auth's session-revocation-on-password-change option explicitly | Medium |
| AUTH-12 | Low | 1 | `session-liveness.service.ts:46` | Liveness transaction id built from `Math.random()` | Use `randomUUID()` | High |
| AUTH-13 | Low | 1 | `dev-admin.controller.ts:21, 41`; `email-verified.guard.ts:28` | Dev role-sync controller is registered in production builds; blocked only at request time | Exclude the controller from the module graph outside development | High |
| AUTH-14 | Low | 1 | `packages/auth/src/config.ts:39`; `email-mfa.service.ts:28`; `email-verification.service.ts:25` | Env validation skipped when `CI` is set; OTP pepper silently falls back to `""` | Remove the CI skip; throw when the secret is absent | High |
| AUTH-15 | Info | 2 | `mock-scenario.util.ts:19-42` | `X-Mock-Scenario` / `?scenario=` forces 404/500/empty responses with no environment gate | Return null unless `NODE_ENV !== "production"` | High |

---

## 3. Detailed findings

### AUTH-01 — Committed operator credentials auto-provisioned in every environment · Critical

`BootstrapModule` is imported unconditionally at `apps/backend/src/app.module.ts:48`, and it registers `DevAdminBootstrapService` as a provider (`bootstrap.module.ts:11`). That service implements `OnModuleInit` with no environment check at all:

```ts
// dev-admin-bootstrap.service.ts:48-93 (abridged)
async onModuleInit(): Promise<void> {
  const origin = process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? "http://localhost:3001"
  for (const account of OPERATOR_ACCOUNTS) {
    if (!existing) { await fetch(`${origin}/api/v1/auth/sign-up/email`, { ... account ... }) }
    await db.update(users)
      .set({ platformRole: account.platformRole, updatedAt: new Date() })
      .where(eq(users.email, account.email)) // ← runs every boot, unconditionally
  }
}
```

The credentials are literals in the repository (`dev-admin.constants.ts:2-9`): `admin@qlegal.local` / `admin12345`, `superadmin@qlegal.local` / `superadmin12345`.

**Attack scenario.** Anyone with read access to this repository — or anyone who guesses the pattern from the public `/admin/signin` and `/superadmin/signin` routes — browses to the production sign-in page and authenticates as `superadmin@qlegal.local` with `superadmin12345`. Because `platformRole` is re-asserted on every boot, revoking it in the database is undone at the next deploy or container restart. The attacker gains super_admin: full user list with emails, identity-audit records, KYC review decisions, payment and refund approval, token ledgers, sub-org management, and DocOnChain credential retrieval (`admin.controller.ts:333-349`).

**Fix.**

```ts
// bootstrap.module.ts
import { env } from "@/config/env.config"

@Module({
  imports: [SessionModule],
  controllers: env.NODE_ENV === "production" ? [] : [DevAdminController],
  providers: env.NODE_ENV === "production" ? [] : [DevAdminBootstrapService],
})
export class BootstrapModule {}
```

and delete the password literals, sourcing them from env in development only. Rotating the two accounts out of the production database is an operational follow-up outside this repo.

### AUTH-02 — Server-side MFA bypass for admin and super_admin sessions · High

```ts
// email-mfa.http.controller.ts:11-20
@Post("admin-session/verify")
async verifyAdminSession(@Req() req, @Session() session) { ... }

// email-mfa.service.ts:214-234
async markAdminSessionVerified(opts) {
  const [user] = await db.select({ platformRole: users.platformRole })...
  if (user?.platformRole !== "admin" && user?.platformRole !== "super_admin")
    throw new ForbiddenException("Admin session required")
  await db.update(sessions).set({ mfaVerifiedAt: now, ... }) // ← no OTP checked
}
```

The only precondition is an authenticated session belonging to an operator. `EmailVerifiedGuard.isAllowedPath` explicitly whitelists `/api/v*/email/mfa/` (`email-verified.guard.ts:22`), so the route is reachable while the session is still MFA-pending.

**Attack scenario.** An attacker obtains an operator password (phishing, reuse, or AUTH-01) and signs in. The session-create hook sets `mfaRequiredAt` (`packages/auth/src/config.ts:396-404`), so the app should stop at `/mfa`. Instead the attacker sends a single `POST /api/v1/email/mfa/admin-session/verify` with the session cookie; the server sets `mfaVerifiedAt` and every subsequent request passes `EmailVerifiedGuard`. MFA provides zero protection for exactly the accounts that most need it.

**Fix.** Delete the endpoint and the service method. If a distinct operator flow is genuinely required, it must still consume a verified OTP:

```ts
async markAdminSessionVerified(opts: { userId: string; sessionId: string; otp: string }) {
  await this.verifyOtp(opts) // must succeed first
  // ...then role check, then mark verified
}
```

### AUTH-03 — Global MFA / email-verification guard bypassed by a query-string substring · High

```ts
// session-context.middleware.ts:13-18
use(req, _res, next) {
  const url = req.originalUrl ?? req.url ?? ""
  if (!url.startsWith("/api/") || url.includes("/auth/")) { next(); return } // ← substring, incl. query
  void this.sessionContext.resolveForRequest(req).then(() => next()).catch(next)
}
```

`req.originalUrl` includes the query string, so `/api/v1/<anything>?x=/auth/` skips session-context resolution. The global guard then short-circuits:

```ts
// email-verified.guard.ts:41-42
const userId = req.qlegalSessionContext?.userId
if (!userId) return true // ← fail-open
```

Meanwhile authentication itself is unaffected: handlers read the session through `@Session()` from `@thallesp/nestjs-better-auth`, which resolves independently. Handlers that fall back to a synthesized context (for example `wallet.controller.ts:35-41` and `sessions.controller.ts:36-43`, both defaulting `role: "none"`) proceed with the real `userId`.

**Attack scenario.** A user whose account has email MFA enabled signs in with a stolen password and is held at the MFA challenge. They then call any owner-scoped endpoint with `?_=/auth/` appended — for example the wallet ledger or session list — and the request executes under their own identity with MFA and email-verification enforcement skipped. Privilege does not escalate beyond the account itself, but the second authentication factor is defeated for every owner-scoped read and write.

**Fix.** Match on the parsed pathname, and make the guard fail closed:

```ts
// session-context.middleware.ts
const path = (req.originalUrl ?? req.url ?? "").split("?")[0] ?? ""
if (!path.startsWith("/api/") || /^\/api\/(v\d+\/)?auth\//.test(path)) { next(); return }

// email-verified.guard.ts — replace `if (!userId) return true`
if (!userId) throw new UnauthorizedException("Authentication required")
```

Note the guard change requires the middleware to have run for every `/api/` route; verify the two together.

### AUTH-04 — No brute-force protection on OTP verification · High

`verifyOtp` in `email-mfa.service.ts:236-290` selects the newest unconsumed OTP, checks expiry and format, compares hashes, and returns. There is no attempt counter, no lockout, and no throttle — and unlike `requestOtp` (which throttles resends at `:152-154`), the verify path calls no rate limiter at all. The same is true of `email-verification.service.ts:145-197`.

**Attack scenario.** An attacker who has a victim's password signs in, triggering an OTP email they cannot read. They then submit guesses against `emailMfa.verifyOtp` with the session cookie. The keyspace is 10⁶ and the OTP lives 5 minutes; with concurrent requests a substantial fraction of the space is reachable inside the window, and the attacker can simply repeat across successive logins because a failed attempt costs nothing. Success yields a fully MFA-verified session.

**Fix.** Add an `attempt_count` column to `email_verification_otps` and enforce a cap:

```ts
const MAX_ATTEMPTS = 5
if ((row.attemptCount ?? 0) >= MAX_ATTEMPTS) {
  await db.delete(emailVerificationOtps).where(eq(emailVerificationOtps.id, row.id))
  throw new ORPCError("TOO_MANY_REQUESTS", { message: "Too many attempts. Request a new code." })
}
if (expected !== row.codeHash) {
  await db.update(emailVerificationOtps)
    .set({ attemptCount: (row.attemptCount ?? 0) + 1, updatedAt: now })
    .where(eq(emailVerificationOtps.id, row.id))
  throw new ORPCError("BAD_REQUEST", { message: "Invalid OTP code." })
}
```

The repo already has `SlidingWindowRateLimitService`; adding a per-user verify limit there is complementary. Endpoint-level limits are carried into Phase 2 as RL-.

### AUTH-05 — Session cookie can be issued without Secure in production · High

```ts
// packages/auth/src/config.ts:319-326
function resolveBetterAuthBaseURL(): string | undefined {
  if (authEnv.BETTER_AUTH_URL) return authEnv.BETTER_AUTH_URL
  const nodeEnv = process.env.NODE_ENV ?? "development"
  if (nodeEnv !== "production") return DEV_DEFAULT_PUBLIC_ORIGIN
  return undefined // ← production, unset
}
// :349-350
const baseURL = resolveBetterAuthBaseURL()
const useSecureCookies = baseURL?.startsWith("https://") ?? false // ← false
```

The only production guardrail, `assertProductionOAuthConfig` (`:170-187`), returns early unless Google OAuth is enabled (`:175`). A production deployment with email/password auth and no `GOOGLE_CLIENT_ID` therefore boots happily with `useSecureCookies: false`, and the cookie path is widened to `/` at `:447-453`.

**Attack scenario.** The session cookie is sent over any plaintext channel the browser can be induced to use — an `http://` asset, a stray redirect, or an attacker-injected subresource on a co-located host. A network-positioned attacker captures the Better Auth session token and replays it for the full 7-day `expiresIn` (`:439`), obtaining the victim's full session including access to notarized documents and KYC records.

**Fix.** Derive the flag from the environment rather than from an optional URL, and make the assertion unconditional:

```ts
const isProduction = (process.env.NODE_ENV ?? "development") === "production"
const useSecureCookies = isProduction || (baseURL?.startsWith("https://") ?? false)
```

and drop the `googleOAuthEnabled` early-return in `assertProductionOAuthConfig` so a missing/non-https `BETTER_AUTH_URL` fails the boot in production regardless of OAuth.

### AUTH-06 — All support tickets readable by any authenticated user · High

```ts
// tickets.controller.ts:14-26 — no @UseGuards, no @Roles
@Implement(v1.ticket.list)
async listTickets() {
  return implement(v1.ticket.list).handler(async () => this.ticketsService.findAll())
}

// tickets.service.ts:14-24
async findAll() { return db.select().from(tickets).orderBy(desc(tickets.createdAt)) } // ← no filter
async findOne({ id }) { const [t] = await db.select().from(tickets).where(eq(tickets.id, idNum)); ... }
```

The presence of `@AllowAnonymous()` on `ticket.submit` (`:29`) confirms a global authentication guard is active, so these two routes require a session — but nothing more. The intended administrative surface for the same data is correctly locked down at `admin.controller.ts:41-54` with `@Roles("super_admin")`, which this path circumvents entirely.

**Attack scenario.** Any client who registers a free account calls `ticket.list` and receives every support ticket ever filed: submitter name, email address, subject, and the free-text concern field. On a platform handling notarization and attorney credentials, those concerns routinely contain case details, document references, and identity-dispute narratives. `ticket.get` additionally allows targeted enumeration by sequential integer id.

**Fix.**

```ts
@Controller()
export class TicketsController {
  @Implement(v1.ticket.list)
  @UseGuards(QlegalSessionGuard, RoleGuard)
  @Roles("admin", "super_admin")
  async listTickets() { ... }

  @Implement(v1.ticket.get)
  @UseGuards(QlegalSessionGuard, RoleGuard)
  @Roles("admin", "super_admin")
  async getTicket() { ... }
}
```

If end users must see their own tickets, pass the session context into the service and filter on `eq(tickets.email, ctx.email)`.

### AUTH-07 — Email verification is unreachable by construction · High

```ts
// packages/auth/src/config.ts:366-388
user: { create: {
  before: async user => ({ data: { ...user, emailVerified: true, emailMfaEnabled: false } }),
  after: async user => { await db.update(users).set({ emailVerified: true, ... }) },
}},
// :412-415
emailAndPassword: { enabled: true, requireEmailVerification: false },
```

Every account is created already verified, twice over. `EmailVerifiedGuard`'s check at `email-verified.guard.ts:60-69` can therefore never reject, and the whole email-verification module is dead code in practice.

**Attack scenario.** An attacker registers using a third party's email address — for example a real attorney's professional address — and immediately holds a fully "verified" account under that identity. They can then submit an ENP application, appear in identity-audit queues, and receive platform correspondence tied to that address, with no email round-trip ever performed. For a platform whose records feed notarial registries, the identity binding between account and email is a control that currently does not exist.

**Fix.** Remove the forced flag from both hooks and let verification flow through the existing OTP module:

```ts
user: { create: { before: async user => ({ data: { ...user, emailMfaEnabled: false } }) } },
emailAndPassword: { enabled: true, requireEmailVerification: true },
```

This is a product decision as much as a security one — flagging it for an explicit accept/reject rather than silent inheritance.

### AUTH-08 — admin can self-promote to super_admin · Medium

`AdminController` applies `@Roles("admin", "super_admin")` at class level (`:17`). Several handlers narrow this with an explicit `@Roles("super_admin")` override — `listTickets` (`:40`), `getTicket` (`:48`), `listSalesLeads` (`:66`), `listTokenTransactions` (`:225`). `updateUserRole` (`:92`) does not. The service accepts the elevated value without further checks:

```ts
// admin.service.ts:355-371
async updateUserRole(userId, role: "enp"|"client"|"admin"|"super_admin"|"sub_org_admin", actorUserId) {
  let platform = "none"
  if (role === "admin" || role === "super_admin" || role === "sub_org_admin") platform = role
  await db.update(users).set({ platformRole: platform, ... }).where(eq(users.id, userId))
}
```

There is also no self-targeting check, unlike `softDeleteUser` which blocks it at `admin.controller.ts:159-161`.

**Fix.** Add `@Roles("super_admin")` above `@Implement(v1.admin.updateUserRole)`, and reject `input.userId === actorId` for privilege-raising transitions. Note `setComplianceAccess` (`:103`) has the same class-level inheritance and grants access to the compliance audit trail — worth the same narrowing.

### AUTH-09 — Open redirect on the liveness callback page · Medium

The file defines a correct validator and then bypasses it on two of three paths:

```ts
// apps/web/app/(site)/appointments/liveness/callback/page.tsx:18-32
function safeLobbyRedirect(redirectUrl, appointmentId) { /* same-origin check, "/" prefix check */ }
// :39
const redirectUrl = searchParams.get("redirect")
// :60 — validated
router.replace(safeLobbyRedirect(redirectUrl, appointmentId) as Route)
// :69-80 — NOT validated, both branches
if (redirectUrl) { globalThis.location.href = redirectUrl }
```

**Fix.** `globalThis.location.href = safeLobbyRedirect(redirectUrl, appointmentId)` in both places at `:70` and `:77`.

### AUTH-10 — DocOnChain invite tokens: plaintext at rest, no expiry, no single-use · Medium

Generation has good entropy (`admin.service.ts:1380`, `randomBytes(24).toString("base64url")`), but redemption is weak:

```ts
// doconchain-invite.service.ts:87-99
const [row] = await db.select().from(doconchainSubOrgInvites)
  .where(and(eq(doconchainSubOrgInvites.token, trimmed), // ← plaintext column
             isNull(doconchainSubOrgInvites.revokedAt))) // ← only revocation, no expiry
```

Both `resolve` and `submit` are `@AllowAnonymous()` (`doconchain-invite.controller.ts:14, 30`), and `submit` (`:34-85`) can be replayed indefinitely to add arbitrary email addresses to the sub-organisation. This is the one token flow that departs from the repo's own correct pattern (see positive assurance below).

**Fix.** Store `tokenHash = sha256(token)`, add `expiresAt` and `consumedAt` columns, look up by hash, and compare with `timingSafeEqual` — mirroring `sessions.service.ts:952-956, 1024`.

### AUTH-11 — No configured session revocation on credential change · Medium

`packages/auth/src/config.ts:437-442` sets only `expiresIn` and `updateAge`. Nothing in the repo revokes sibling sessions when a password changes. Confidence is Medium because the effective behaviour depends on Better Auth defaults; the fix is nonetheless in-repo (set the option explicitly).

Role changes and deactivation are already handled — see positive assurance A6/A7 — so this finding is narrowly about credential rotation.

---

## 4. Positive assurance — what was verified as correct

| # | Control | Evidence |
|---|---------|----------|
| A1 | OTP generation is CSPRNG-backed, not `Math.random()` | `email-mfa.service.ts:23-25` and `email-verification.service.ts:18-21` both use `crypto.randomInt` |
| A2 | OTPs are hashed at rest and peppered with the auth secret | `email-mfa.service.ts:27-30`; `email-verification.service.ts:23-27` |
| A3 | OTPs are single-use | MFA deletes all matching rows inside a transaction (`email-mfa.service.ts:268-284`); verification sets `consumedAt` guarded by `isNull(consumedAt)` (`email-verification.service.ts:178-194`) |
| A4 | Booking invite tokens: strong entropy, hash-at-rest, expiry, constant-time compare | `appointments.service.ts:691-695` (`randomBytes(24)`, sha256, 7-day expiry); `:5366` `timingSafeEqual`; column `bookingInviteTokenHash` is unique (`packages/db/src/schema.ts:497`) |
| A5 | Session guest invite tokens: same correct pattern | `sessions.service.ts:952-956` (`randomBytes(24)`, sha256, 48-hour expiry); `:1024` `timingSafeEqual`; `guestInviteTokenHash` (`schema.ts:2357`) |
| A6 | Role is always derived server-side, never accepted from the client | `session-context.service.ts:126` calls `qlegalRoleFromProfiles`, which reads only `users.platformRole` plus profile rows (`effective-app-role.ts:16-27`) |
| A7 | Soft-deleted users cannot hold a session; role is re-derived per request | `session-context.service.ts:82-84` returns null when `deletedAt` is set, so deactivation and role changes take effect on the next request without explicit revocation |
| A8 | Session context is bound to the authenticated user | Mismatch between `qlegal.userId` and `session.user.id` throws FORBIDDEN in every controller that uses the pattern — `wallet.controller.ts:22-29`, `sessions.controller.ts:44-48`, `email-mfa.controller.ts:29-33`, and the equivalents in tokens, signed, quicksign, enb-access, document-review-requests, enp-commission-applications |
| A9 | File read/delete is ownership-checked before the handler runs | `FileObjectTenancyGuard` on GET `:id` (`files.controller.ts:238-240`) and DELETE `:id` (`:261-264`), delegating to `files.userCanAccessFile` (`file-object-tenancy.guard.ts:30`) |
| A10 | File upload is tenancy- and role-scoped | `@TenantSubOrgFromInput("sub_org_id")` + `TenancyGuard` + `@Roles("enp")` (`files.controller.ts:61-63`); `TenancyGuard` validates the sub-org against `q.subOrgIds` (`tenancy.guard.ts:69-71`) |
| A11 | Privileged upload purposes cannot be smuggled through the generic path | Asserted by test at `files.service.spec.ts:142-162` |
| A12 | Compliance audit surface is gated | `ComplianceAccessGuard` at class level on all three compliance controllers (`compliance-audit.controller.ts:31`, `compliance-document-notarized.controller.ts:28`, `compliance-av-recording.controller.ts:27`), allowing platform admins or an explicit `complianceAuditAccess` grant (`compliance-access.guard.ts:16-18`) |
| A13 | Admin cannot delete operator accounts or themselves | `admin.service.ts:617-619`; `admin.controller.ts:159-161` |
| A14 | Post-authentication navigation rejects absolute and protocol-relative targets | `navigate-after-auth.ts:32-36` — `safeAppPath` requires a leading `/` and rejects `//` |
| A15 | OAuth state handling is delegated to Better Auth with explicit hygiene | `trustedOrigins` sourced from env (`config.ts:425`); stale state cookies cleared before social sign-in and after sign-out (`config.ts:291-317`); production https assertion when OAuth is enabled (`:170-187`) |
| A16 | ENP self-service does not grant the ENP role | `authProfile.bootstrapRole` creates the profile, but `effectiveAppRole` only returns `"enp"` once `isEnpOnboardingComplete(enp)` is true (`effective-app-role.ts:24`) |
| A17 | Liveness room-token comparison is constant-time | `session-liveness.service.ts:222` |

---

## 5. Open questions carried into later phases

- **Phase 2 (RL-):** no rate limit exists on `emailMfa.verifyOtp`, `emailVerification.verifyOtp`, `ticket.submit` (anonymous), or the Better Auth sign-in mount. `SlidingWindowRateLimitService` is currently only wired into file uploads (`files.controller.ts:75-79`) and the chatbot. Also: `bootstrap.ts:265` sets `trust proxy` to `true` unconditionally — assess X-Forwarded-For spoofing against the checked-in Nginx config.
- **Phase 3 (FILE-/PII-):** `files.userCanAccessFile` was confirmed to be called but its internal logic was not read — verify the ownership predicate itself. Also: OTP plaintext is logged outside production (`email-mfa.service.ts:179-183`), gated on `NODE_ENV` — confirm that gate holds for staging.
- **Phase 5 (API-):** how `BETTER_AUTH_TRUSTED_ORIGINS` is parsed (`config.ts:425`, naive `split(",")` with no trimming) interacts with backend CORS; and the proxy MFA gate fails open on backend error (`proxy-app-gates.ts:132-134`), which is acceptable only because the server-side guard is authoritative — a dependency now weakened by AUTH-03.
- **Phase 6 (SEC-):** AUTH-01's credentials are also a hardcoded-secret finding; AUTH-14's `skipValidation: !!process.env.CI` belongs to the env-validation review.
- **Not yet walked:** of the 43 v1 modules I read the guard/authorization surface for roughly 20. The remainder (registry, messages, cert-exam, commission-hearings, home, verify, integration, onboarding, platform-modules, legal-templates, enp-document-types, sales-leads, livekit-usage, signed, document-review-requests) were confirmed to use the in-handler context pattern but their per-service ownership predicates were not exhaustively read. Given the absence of a fail-closed guard backstop, I recommend Phase 7 include a targeted re-sweep of those services rather than assuming parity.

---

**Phase 1 complete.** No files were modified. Awaiting your review before starting Phase 2 (Rate Limiting, Abuse Prevention & Input Validation/Injection).
