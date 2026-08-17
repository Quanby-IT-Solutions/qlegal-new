# SEC-6 Frontend: Secretary Routing And Shell

## Goal

Route secretary users into a separate `/secretary` console with its own guarded layout and navigation shell.

## Files

- Modify: `apps/web/features/auth/lib/navigate-after-auth.ts`
- Modify: `apps/web/features/auth/lib/admin-role.ts`
- Modify: `apps/web/features/auth/lib/admin-role.test.ts`
- Modify: `apps/web/features/navigation/nav-config.ts`
- Create: `apps/web/app/(secretary)/layout.tsx`
- Create: `apps/web/features/secretary/components/secretary-sidebar-shell.tsx`
- Create: `apps/web/features/secretary/components/secretary-forbidden.tsx`

## Steps

- [ ] Add `"secretary"` to `SiteRole`.
- [ ] Add `secretaryNavItems` for Overview, Requests, ENB Access, Registry, Reports, and Messages.
- [ ] Return secretary nav items from `getNavItemsByRole("secretary")`.
- [ ] Update `navigate-after-auth.ts` so `me?.role === "secretary"` routes to `/secretary` before onboarding checks.
- [ ] Keep `homeHrefForRole("secretary") === "/secretary"` and add/adjust tests if missing.
- [ ] Create `(secretary)/layout.tsx` using the existing admin layout pattern: `resolveProtectedSession`, MFA check, dashboard profile load, secretary-only guard, and forbidden state for authenticated non-secretaries.
- [ ] Build `SecretarySidebarShell` with grouped nav, active state, mobile close behavior, account menu, role badge, sign-out, theme controls if the current shell exposes them, and unread message badge placeholder wired to the messages query when available.
- [ ] Build `SecretaryForbidden` with a route back to the user's appropriate home.

## Verification

Run:

```bash
pnpm --filter @repo/web test -- admin-role
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Manual checks:

- Secretary login lands on `/secretary`.
- Non-secretary users cannot use the secretary shell.
- Unauthenticated `/secretary` redirects to login.
- Mobile sidebar closes after selecting a nav item.

## Commit And Rename

```bash
git add apps/web/features/auth/lib apps/web/features/navigation/nav-config.ts 'apps/web/app/(secretary)/layout.tsx' apps/web/features/secretary/components/secretary-sidebar-shell.tsx apps/web/features/secretary/components/secretary-forbidden.tsx
git commit -m "feat: add secretary routing and shell"
git mv docs/tickets/secretary-role-enp-assignment/frontend/sec-6-secretary-routing-shell.md docs/tickets/secretary-role-enp-assignment/frontend/sec-6-secretary-routing-shell-DONE.md
git add docs/tickets/secretary-role-enp-assignment/frontend/sec-6-secretary-routing-shell-DONE.md
git commit -m "docs: mark secretary shell ticket done"
```

