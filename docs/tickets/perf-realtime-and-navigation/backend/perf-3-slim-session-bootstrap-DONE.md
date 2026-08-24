# PERF-3 Backend: Slim Session Bootstrap For Navigation

**Agent lane:** B (`agent-lanes.md`) — then PERF-4, PERF-5, PERF-6.

## Goal

Give authenticated layouts a **read-only** payload that answers “who is this user, what shell do they get?” without running `/profile/me` side effects. Layouts currently block every click on invite claiming, identity expiry, and possible Supreme Court sync.

## Files

- Modify: `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts` (or a small new schema file next to it — do not create `*.types.ts` in `apps/`)
- Modify: `packages/contracts/src/modules/v1/auth-profile/auth-profile.contract.ts`
- Modify: `packages/contracts/src/index.ts` if a new export is required
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.controller.ts`
- Create: `apps/backend/src/modules/v1/auth-profile/auth-profile.bootstrap.spec.ts` (name to match existing spec style)

## Steps

- [ ] Add a contract procedure e.g. `authProfile.bootstrap` / `GET /profile/bootstrap` (name consistently with existing auth-profile routes).
- [ ] Response is only what shells need, for example: `userId`, `role`, `email`, `name`, `termsAcceptedAt`, module flags already used by nav (`notarizeModuleEnabled`, `appointmentsModuleEnabled`, …), `firmBranding` if already cheap. **No** invite claiming, **no** SC sync, **no** `ALTER TABLE`, **no** DocOnChain auto-join.
- [ ] Implement with a small number of parallel SELECTs (user + enp/client profiles + flags). Reuse `effectiveAppRole`. Do not call `getProfile`.
- [ ] Keep `GET /profile/me` for settings/onboarding that need the full DTO (PERF-4 will strip its side effects).
- [ ] Tests: bootstrap does not call invite/SC helpers (mock/spy); role mapping matches `getProfile` for client/enp/admin/secretary.

## Verification

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend test -- auth-profile
pnpm --filter @repo/backend typecheck
```

## Out of scope

- Frontend layout switch (PERF-5).
- Moving side effects (PERF-4) — this ticket must not add them to bootstrap.

## Dependencies

None. Can land before PERF-4.

## Commit And Rename

```bash
git add packages/contracts/src/modules/v1/auth-profile packages/contracts/src/index.ts apps/backend/src/modules/v1/auth-profile
git commit -m "$(cat <<'EOF'
feat: add slim session bootstrap for navigation

EOF
)"
```
