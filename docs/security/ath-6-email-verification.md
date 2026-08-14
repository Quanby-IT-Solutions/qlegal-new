# ATH-6 — Require real email verification at signup (AUTH-07)

**Cutoff:** accounts created **before** migration `20260814200000_email_verified_default_false` keep their stored `email_verified` value. That migration only changes the column default to `false`. It does **not** `UPDATE` existing rows.

## What changed

- User-create hooks no longer force `emailVerified: true`.
- `emailAndPassword.requireEmailVerification` is `true` (Better Auth will not treat sign-in as complete until verified).
- New rows default to `email_verified = false`.
- Verification uses the existing CSPRNG 6-digit OTP (`EmailVerificationService`: SHA-256 + pepper, 5-minute TTL, single-use `consumedAt`).
- Google accounts with a linked `google` provider are still treated as verified (`auth-profile.service` backfill).
- `EmailVerifiedGuard` returns 403 `Email verification required` on protected APIs until OTP success.

## Signup session

Better Auth skips the session cookie when `requireEmailVerification` is true. A signup-only plugin issues a session so `/verify-email` can call the existing OTP endpoints. Protected APIs stay blocked by the guard until the OTP is consumed.

Returning unverified users who try to sign in receive `EMAIL_NOT_VERIFIED`. Better Auth re-sends the verification OTP (`sendOnSignIn`). They complete `/verify-email` with that code (session from the original signup, or email + OTP if the cookie is gone), then sign in again.

## Staging delivery check (DoD)

Record this before production deploy — delivery is now user-facing.

1. Apply migration `20260814200000_email_verified_default_false`.
2. Register a **new** email on staging.
3. Confirm the row is `email_verified = false`.
4. Confirm the transactional `email_verification_otp` message arrives (or the backend `[dev-otp]` log in local/dev).
5. Submit the 6-digit code on `/verify-email`.
6. Confirm `email_verified = true` and that a protected API (e.g. dashboard) succeeds.
7. Confirm a grandfathered staging account (created before cutoff) can still sign in without a new OTP.
8. Confirm Google sign-in still lands verified (no `/verify-email` loop).
