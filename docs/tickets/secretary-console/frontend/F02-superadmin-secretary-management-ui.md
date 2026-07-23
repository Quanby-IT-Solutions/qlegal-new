# F02 Superadmin Secretary Management UI

## Goal

Add a superadmin-only admin page for creating secretary accounts, viewing the generated temporary password once, deactivating secretaries, and managing assigned ENPs.

## Files To Create Or Modify

- Create `apps/web/app/(admin)/admin/secretaries/page.tsx`
- Modify `apps/web/features/admin/api/admin.hooks.ts`
- Create `apps/web/features/admin/components/admin-secretaries-content.tsx`
- Create `apps/web/features/admin/components/create-secretary-dialog.tsx`
- Create `apps/web/features/admin/components/secretary-enp-assignment-dialog.tsx`
- Modify `apps/web/features/navigation/nav-config.ts`
- Modify `apps/web/features/navigation/components/admin-sidebar-shell.tsx` if the nav group needs a new item icon or grouping

## Requirements

- Load `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `security-hardening`, and `testing-strategies` before implementation.
- Add an admin nav item `Secretaries` at `/admin/secretaries`, visible only to `super_admin`.
- Page must be inaccessible or forbidden for `admin`, `sub_org_admin`, `enp`, `client`, and `secretary`.
- Use backend admin secretary-management endpoints from B02.
- Show a table of secretary accounts with:
  - name
  - email
  - active/deactivated status
  - assigned ENP count
  - created date
  - row actions for assignments and deactivation
- Create secretary dialog must collect only name and email.
- After successful creation, show the generated temporary password exactly once in a clear success state.
- Do not persist the temporary password in component state after the dialog is closed.
- Assignment dialog must allow selecting multiple certified ENPs and saving active assignment changes.
- Deactivation action must require a confirmation dialog.
- Do not show unrelated admin user-role mutation controls inside this page.

## Implementation Notes

- Follow admin table and dialog conventions from existing `admin-users-content.tsx` and `admin-sub-orgs-content.tsx`.
- Use TanStack Query invalidation after create, assign, unassign, and deactivate.
- The temporary password display should include a copy button and explanatory copy that the password cannot be viewed again.
- Use form validation with local schema patterns already used in admin/auth forms.
- Keep assignment state derived from the API response, not from untrusted client role calculations.
- Use icon buttons with accessible labels for row actions.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/web test -- admin
pnpm --filter @repo/web typecheck
pnpm lint
```

Manual verification:

- Superadmin sees `Secretaries` in admin navigation.
- Admin and sub-org admin do not see `Secretaries`.
- Creating a secretary shows a one-time temporary password.
- Closing the create dialog removes the visible temporary password.
- Assignment updates refresh the secretary list.
- Deactivation removes active access in the displayed state.

## Done Criteria

- Superadmin can manage secretary accounts and assignments in the admin UI.
- Generated password handling is one-time and not persisted after close.
- Non-superadmin roles cannot see or use the page.
- Relevant changes are committed with a focused message such as `feat: implement F02 secretary management ui`.
