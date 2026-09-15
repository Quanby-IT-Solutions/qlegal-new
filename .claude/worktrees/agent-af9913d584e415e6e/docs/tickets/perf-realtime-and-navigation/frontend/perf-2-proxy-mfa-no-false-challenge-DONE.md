# PERF-2 Frontend: Proxy Must Not Fake An MFA Challenge

**Agent lane:** A (`agent-lanes.md`) — after PERF-1, then PERF-12.

## Goal

Stop sending already-logged-in users to `/mfa` when MFA is off, already verified, or the status call is slow/down. Navigation timeouts currently look like “please enter your OTP.”

## Root cause (do not “fix” by weakening API guards)

`apps/web/proxy-app-gates.ts`:

- `!res.ok` → `redirect("/mfa")`
- `mfaVerified !== true` → `redirect("/mfa")` (missing field counts as unverified)
- `catch` (timeout, network) → `redirect("/mfa")`

Production timeout is **3s**. Layouts only redirect when `mfaVerified === false`. Client `navigateToMfa` **continues into the app** if status cannot be read. The proxy is the layer that invents the challenge.

EDG-6 asked the proxy to fail closed. **Closed must not mean the MFA page.** Unknown status ≠ MFA required. API/session guards remain the authority (ATH-3).

## Files

- Modify: `apps/web/proxy-app-gates.ts`
- Modify: `apps/web/proxy-app-gates.test.ts`
- Modify: `apps/web/features/auth/server/load-email-mfa-status.ts` only if the loader’s timeout/null handling should match the proxy (do **not** edit `app/**/layout.tsx` — Agent B / PERF-5 owns layouts)

## Steps

- [ ] Redirect to `/mfa` **only** when the status response is OK **and** `enabled === true` **and** `mfaVerified === false`.
- [ ] On timeout, abort, 5xx, or unreadable JSON: `NextResponse.next()` (let RSC run). Do **not** redirect to `/mfa`. Do not fail-open **into skipping a known pending challenge** — if a **cached** last-known status for this session is `enabled && !verified`, still redirect.
- [ ] Add a short in-memory cache (same pattern as `maintenanceStatusCache`, TTL ≥ 15s) keyed by session cookie hash: `{ enabled, mfaVerified }`. Prefetch + click must not each wait on Nest.
- [ ] Skip the MFA network call entirely on Next prefetch (`next-router-prefetch` / `purpose: prefetch`) when cache is warm; if cache is cold, still do not block prefetch with a 3s timeout — use a short timeout or skip and let the click path check.
- [ ] Do not edit layouts. Site layout already redirects only when `mfaVerified === false`. PERF-5 must keep that rule when it rewrites layouts.
- [ ] Replace the test `fails closed when MFA status cannot be evaluated` that currently expects `/mfa`. New cases:
  - Status timeout / fetch throw → **200 / next**, not `/mfa`.
  - `{ enabled: false, mfaVerified: true }` → next.
  - `{ enabled: true, mfaVerified: true }` → next.
  - `{ enabled: true, mfaVerified: false }` → `/mfa`.
  - Non-OK HTTP → next (not `/mfa`).
  - Keep AUTH-03 prefix bypass test: pending MFA still cannot use `/loginx`.

## Verification

```bash
pnpm --filter @repo/web test -- proxy-app-gates
pnpm --filter @repo/web typecheck
```

Manual: logged-in MFA-off account, DevTools → Network → block `/email/mfa/status` (or throttle). Click several nav links. Must stay in the app, never `/mfa`.

## Out of scope

- Slim `/profile/me` (PERF-3/4/5).
- Changing MFA product default.

## Dependencies

PERF-1 (status always includes `enabled`). Can start PERF-2 tests with today’s `{ enabled, mfaVerified }` body.

## Commit And Rename

```bash
git add apps/web/proxy-app-gates.ts apps/web/proxy-app-gates.test.ts apps/web/features/auth/server apps/web/app
git commit -m "$(cat <<'EOF'
fix: stop proxy sending logged-in users to mfa on timeout

EOF
)"
```
