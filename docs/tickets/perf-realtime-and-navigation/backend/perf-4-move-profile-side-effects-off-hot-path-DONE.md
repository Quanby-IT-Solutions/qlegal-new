# PERF-4 Backend: Remove Side Effects From `GET /profile/me`

**Agent lane:** B (`agent-lanes.md`) — after PERF-3, then PERF-5, PERF-6.

## Goal

`AuthProfileService.getProfile` is on every navigation (and client `useAuthProfileMeQuery`). It currently does writes and provider calls. After this ticket, GET profile is a read. Side effects run from explicit mutations, login, or a background job.

## Current hot-path work to remove from GET

In `auth-profile.service.ts` `getProfile`:

- `ensureMiddleNameColumns()` (`ALTER TABLE … IF NOT EXISTS` on first call per process)
- `doconchainInvites.claimPendingInvitesForUser`
- `firmClients.claimPendingInvitesForUser` (including the later repeat)
- `tryAutoJoinDoconchainOrganization` from GET
- `expireIdentityIfNeeded` / `reconcileStaleIdentityFailure` if they write
- `syncEnpScCommissionStatusIfStale` (Supreme Court HTTP)

Re-selecting ENP/client rows after each mutation is a symptom of those writes.

## Files

- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/lib/sync-enp-sc-commission-status.ts` only if you add a non-GET entrypoint
- Modify or create specs under `apps/backend/src/modules/v1/auth-profile/`
- Optional: cron/module that already exists for identity — attach SC sync there rather than inventing a new scheduler if one fits

## Steps

- [ ] Split a private `readProfile(userId)` used by both `getProfile` and PERF-3 bootstrap if that avoids duplication without pulling side effects back in.
- [ ] Move invite claim + DocOnChain auto-join to post-login / verify-email / explicit “accept invite” paths that already exist. Do not claim on every GET.
- [ ] Move `syncEnpScCommissionStatusIfStale` off GET. Options: existing cron, or fire-and-forget **after** the HTTP response (do not `await` it in `getProfile`). Prefer not awaiting provider HTTP on the request.
- [ ] Stop `ALTER TABLE` from the request path. Middle-name columns belong in a Drizzle migration only; delete `ensureMiddleNameColumns` from GET (keep a one-shot migration if columns are not already in `schema.ts`).
- [ ] Parallelize remaining independent SELECTs (user, enp, client, module flags).
- [ ] Tests: `getProfile` does not await SC client; invite claim not invoked on GET; profile still returns role and KYC fields from DB.

## Verification

```bash
pnpm --filter @repo/backend test -- auth-profile
pnpm --filter @repo/backend typecheck
```

## Out of scope

- Frontend consumers (PERF-5).
- MFA proxy (PERF-2).

## Dependencies

PERF-3 can ship without this, but layouts stay slow until PERF-4 **or** PERF-5 uses bootstrap only.

## Commit And Rename

```bash
git add apps/backend/src/modules/v1/auth-profile packages/db/src/schema.ts packages/db/src/migrations
git commit -m "$(cat <<'EOF'
fix: remove side effects from profile me hot path

EOF
)"
```
