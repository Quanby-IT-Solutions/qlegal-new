# PERF-1 Backend: Cheap, Explicit MFA Status

**Agent lane:** A (`agent-lanes.md`) — then PERF-2, PERF-12.

## Goal

Make `GET /email/mfa/status` a fast, unambiguous read so the Next proxy and layouts can tell **MFA off / already verified / challenge required** apart from **backend slow**. Today a timeout is treated as “go to `/mfa`” even though product MFA defaults off.

## Why users see MFA while already logged in

1. Proxy `runAppProxyGates` fail-closes to `/mfa` on timeout, 5xx, or `mfaVerified !== true`.
2. Status still runs after full session middleware (Better Auth `getSession` + profile/sub-org queries). Under pool saturation the **status call itself** times out.
3. `getStatus` is already correct when it succeeds: MFA off → `{ enabled: false, mfaVerified: true }`. The failure mode never returns that body.

This ticket is the backend half. PERF-2 changes the proxy. Ship PERF-1 first so PERF-2 can key off `enabled`.

## Files

- Modify: `packages/contracts/src/modules/v1/email-mfa/email-mfa.schema.ts`
- Modify: `packages/contracts/src/modules/v1/email-mfa/email-mfa.contract.ts` only if the route docs/summary need updating
- Modify: `apps/backend/src/modules/v1/email-mfa/email-mfa.service.ts`
- Modify: `apps/backend/src/modules/v1/email-mfa/email-mfa.controller.ts` only if session resolution can be slimmed without weakening auth
- Create or modify: `apps/backend/src/modules/v1/email-mfa/email-mfa.service.spec.ts` (or adjacent spec)
- Modify: `apps/backend/src/common/session/session-context.middleware.ts` only if MFA status can skip the heavy profile/sub-org build (session id + user id are enough)

## Steps

- [ ] Keep `enabled` and `mfaVerified` required on `EmailMfaStatusSchema`. Do not make clients guess from a missing field.
- [ ] Document in schema comments: `enabled: false` means **do not challenge**; `mfaVerified: true` with `enabled: true` means this session already passed MFA.
- [ ] Keep `getStatus` short-circuit when `isEmailMfaRequiredForUser` is false (already returns verified). Do not load OTPs in that branch.
- [ ] Avoid extra DB work on the MFA-off path. Session context for this route only needs `userId` + `sessionId` — not ENP/client/sub-org graphs. If middleware always builds the full graph, add a skip for `GET /api/v1/email/mfa/status` **or** a dedicated lightweight resolver used only by this controller. Do not skip authentication.
- [ ] Never throw/5xx from `getStatus` for “MFA not required” or missing OTP row. Those are `mfaVerified: true` or `false` with `enabled` set.
- [ ] Tests:
  - MFA preference off → `{ enabled: false, mfaVerified: true }` without OTP query.
  - MFA on, session `mfaVerifiedAt` set → `{ enabled: true, mfaVerified: true }`.
  - MFA on, required and unverified → `{ enabled: true, mfaVerified: false }`.
  - DB preference read failure still treats MFA as off (matches `isEmailMfaRequiredForUser`).

## Verification

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend test -- email-mfa
pnpm --filter @repo/backend typecheck
```

## Out of scope

- Proxy redirect behavior (PERF-2).
- Changing product default (MFA stays opt-in).
- Redis.

## Commit And Rename

```bash
git add packages/contracts/src/modules/v1/email-mfa apps/backend/src/modules/v1/email-mfa apps/backend/src/common/session
git commit -m "$(cat <<'EOF'
fix: keep mfa status cheap and explicit

EOF
)"
```
