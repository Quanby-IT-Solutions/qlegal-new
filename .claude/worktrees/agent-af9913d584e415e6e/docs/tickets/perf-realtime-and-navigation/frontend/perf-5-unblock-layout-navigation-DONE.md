# PERF-5 Frontend: Unblock Layout Navigation

**Agent lane:** B (`agent-lanes.md`) — after PERF-3 and PERF-4, then PERF-6.

## Goal

Authenticated layouts must not `await` full `/profile/me` (or duplicate MFA) before painting the shell. Admin/secretary currently waterfall MFA then profile. Many pages call `loadDashboardProfile()` again for a role check.

## Files

- Modify: `apps/web/features/dashboard/server/load-dashboard-profile.ts` or add `load-session-bootstrap.ts` beside it
- Modify: `apps/web/app/(site)/layout.tsx`
- Modify: `apps/web/app/(admin)/layout.tsx`
- Modify: `apps/web/app/(secretary)/layout.tsx`
- Modify: `apps/web/app/(warehouse)/layout.tsx` if it has the same waterfall
- Modify: `apps/web/features/navigation/components/site-nav-server.tsx`
- Modify thin pages that only load profile for redirects/module flags, including:
  - `apps/web/app/(site)/dashboard/page.tsx`
  - `apps/web/app/(site)/appointments/page.tsx`
  - `apps/web/app/(site)/messages/page.tsx`
  - other `(site)` pages that `await loadDashboardProfile()` solely for role/module
- Modify hooks/types in `apps/web/features/dashboard/` only as needed to accept bootstrap vs full profile

## Steps

- [ ] Add a server loader for PERF-3 `authProfile.bootstrap` with `React.cache` and `cache: "no-store"` + a **short** timeout (do not use 8s). Prefer `INTERNAL_API_BASE_URL`.
- [ ] Site layout: `resolveProtectedSession` then `Promise.all([mfa, bootstrap])`. Do not call `loadDashboardProfile` in the layout unless a field is missing from bootstrap. Terms modal uses `bootstrap.termsAcceptedAt`. Keep MFA redirect as **`mfa?.mfaVerified === false` only** (never `!== true`). Do not edit `proxy-app-gates.ts`.
- [ ] Admin and secretary layouts: **parallel** MFA + bootstrap (today they are sequential). Redirect rules stay the same.
- [ ] `SiteNavServer`: use cached bootstrap/session; do not await a second profile GET.
- [ ] Pages: reuse `loadDashboardProfile` / bootstrap from `React.cache` (same request). Do not add new uncached fetches. Role redirects can use bootstrap.
- [ ] Pass bootstrap/profile into client shells as `initialData` so `useAuthProfileMeQuery` does not refetch immediately (`staleTime` already 60s — keep it).
- [ ] `FirmThemeApplier` should use the same query key/initial data, not a separate uncached `/profile/me` on every load if branding is on bootstrap.

## Verification

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Manual: DevTools Network on click Dashboard → Appointments. Must **not** show a new `/profile/me` plus MFA plus get-session waterfall totaling multiple seconds. Bootstrap + session only.

## Dependencies

PERF-3 (bootstrap endpoint). PERF-2 should already be in so clicks are not stolen to `/mfa`.

## Commit And Rename

```bash
git add apps/web/app apps/web/features/dashboard/server apps/web/features/navigation
git commit -m "$(cat <<'EOF'
fix: stop blocking page clicks on full profile me

EOF
)"
```
