# AUTH-1 — Client-side authentication interface required from the backend

**Raised by:** AUTH-1 · **Status: issued to the Client's backend team**
**TOR:** Sec. 3.5 (backend enablement), INT-02, FR-AU-01/04/05/08, SEC-01..05
**Risks:** `R-01` (bearer tokens), `R-02` (mobile MFA) · **Note:** `WN-021`

AUTH-1's technical note requires the Developer to *"specify the exact client interface
needed for bearer tokens and MFA to the backend team in week 1"*. This is that
specification. It describes what the mobile app needs in order to hold a session at all;
it does not design the backend, and the endpoints below are proposals for the Client's
backend team to accept, amend or replace with an equivalent.

**Nothing here is a workaround.** TOR Sec. 3.5 and AUTH-1's technical note both prohibit
insecure client-side substitutes, and §4 records one that is already present in the
repository and must be removed rather than kept.

---

## 1. What exists today — verified, not assumed

| Check | Result |
|---|---|
| Better Auth plugins configured | `openAPI` only — `packages/auth/src/config.ts` |
| Occurrences of `bearer` in `packages/auth/src/` | **zero** |
| Swagger security schemes (`addBearerAuth`) | **none registered** |
| Inbound `Authorization` header handling in `apps/backend/src/` | **none** — every match is *outbound* (TLPE, LiveKit, DocuSign, LMS, DocOnChain, SC registry) |
| How `/api/v1/*` identifies a caller | `@Session()` from `@thallesp/nestjs-better-auth` — the Better Auth **cookie** |

**The consequence is worse than a missing feature.** `/api/v1/email/verification/*` reads
`session.user?.id` and, when it is absent, returns `{ emailVerified: false }`,
`{ ok: false }` or zero-epoch timestamps — **HTTP 200 with a falsy body, not 401**. A
native client without a cookie therefore cannot distinguish "not signed in" from "the code
was wrong", which is precisely the distinction ONB-6 has to put in front of a user in plain
language (SF-19, FR-GEN-05).

## 2. What the mobile client needs — bearer tokens (R-01, INT-02)

### 2.1 Issue a token pair

```
POST /api/v1/auth/token
Body:      { "email": string, "password": string }
200:       { "accessToken": string,        // short-lived, minutes
             "refreshToken": string,       // long-lived, rotated on use
             "expiresIn": number,          // seconds until accessToken expiry
             "mfaRequired": boolean }      // see §3
401:       { "code": "invalid_credentials" }
423:       { "code": "account_locked", "retryAfter": number }
```

`expiresIn` is required and is not negotiable: FR-AU-04 and SF-23 require the app to warn
*before* expiry and offer an extension. A client that discovers expiry by receiving a 401
cannot warn anybody.

### 2.2 Refresh, with rotation

```
POST /api/v1/auth/token/refresh
Body:      { "refreshToken": string }
200:       { "accessToken": string, "refreshToken": string, "expiresIn": number }
401:       { "code": "refresh_expired" }     // the user must sign in again
409:       { "code": "refresh_reused" }      // rotation replay — revoke the family
```

Rotation with reuse detection, because a refresh token on a mobile device is the
long-lived credential and a stolen one is otherwise indefinitely valid.

### 2.3 Revoke

```
POST /api/v1/auth/token/revoke
Body:      { "refreshToken": string, "allDevices": boolean }
204:       (no content)
```

FR-AU-05 and SEC-05 require sign-out to clear session material. Clearing it only on the
device leaves a live token on the server, so revocation must be a server call — and it must
succeed **or fail loudly**, since a silent failure is a session the user believes is closed.

### 2.4 Accept the token on every `/api/v1/*` route

`Authorization: Bearer <accessToken>` as an alternative to the session cookie, with a
**401 and a machine-readable code** when it is absent, malformed or expired:

```
401 { "code": "token_expired" }      → the client refreshes and retries once
401 { "code": "token_invalid" }      → the client signs the user out
403 { "code": "mfa_required" }       → see §3
403 { "code": "email_unverified" }   → the client routes to ONB-6
```

The codes matter more than the shapes. FR-GEN-05 forbids raw codes reaching the user, so
the client maps each to plain-language copy; it cannot map a body it has to guess at.

### 2.5 Session issuance on email verification (AUTH-1 AC 6)

`POST /api/v1/email/verification/verify` must, on success, return the same token pair as
§2.1 — or the caller must be able to exchange the verification result for one. ONB-6 has no
password to present: the user arrived from an email link. Without this, the sequencing rule
that puts AUTH-1 before ONB-6 has nothing to deliver.

## 3. What the mobile client needs — MFA (R-02, AUTH-2)

The routes exist — `packages/contracts/src/modules/v1/email-mfa/email-mfa.contract.ts`
publishes `/email/mfa/{status,request,verify,preference}` — but they authenticate by
cookie, and `EmailVerifiedGuard` is global, so for an MFA-enabled user most `/api/v1/*`
routes answer `403` until OTP verification.

What the client needs added:

1. The four MFA routes accept `Authorization: Bearer` on a **partially authenticated**
   access token — one that permits the MFA exchange and nothing else.
2. `POST /email/mfa/verify` returns a fully authenticated token pair on success.
3. The `403` carries `{ "code": "mfa_required" }` so the client can route to OTP entry
   rather than showing a generic failure on every screen.
4. `POST /email/mfa/request` states its resend cooling-off period in the response, so the
   app can show a countdown rather than a button that silently does nothing.

This is specified here rather than in AUTH-2 because the `403` reaches **every**
authenticated screen, not only the MFA screen. It is a Wave-1 coordination item.

## 4. An insecure substitute already in the repository — to be removed by AUTH-1

`apps/mobile/lib/services/api/api_client.dart` (Turbo Template scaffolding) persists Better
Auth session cookies **twice**:

* `PersistCookieJar(storage: FileStorage('<app documents>/.cookies/'))` — plaintext files
  in the app documents directory, which on iOS is **included in device and iCloud backups**
  by default; and
* `SecureStorageService.setCookie(...)`, which is Keychain/Keystore-backed.

The second is acceptable; the first is a direct breach of **SEC-02** (credentials in
Keychain/Keystore **only**), **SEC-03** and **SEC-04** (never in backups). It is recorded as
`R-17` and is AUTH-1's to remove — together, not separately, because deleting the jar while
the backend still authenticates by cookie would simply break sign-in. That is the practical
reason the bearer-token gap has to close before AUTH-1 can build: **the app cannot hold a
session securely and hold it by cookie at the same time.**

## 5. What the Developer will build the moment this lands

No backend work is being waited on beyond §2 and §3. On acceptance, AUTH-1 delivers: the
auth client, a Keychain/Keystore-only token store, pre-expiry warning and extension through
FND-6 (SF-23), return-to-context after re-auth, the sign-out purge, and the default-off
biometric unlock toggle (FR-AU-06) — subject to the two design gates in `WN-021`.

## 6. Decision requested

1. Accept, amend or replace §2 and §3, and state a target date.
2. Confirm §2.5 — that email verification can issue a session for a native client.
3. Confirm that the error codes in §2.4 will be stable, since plain-language copy is
   written against them.
