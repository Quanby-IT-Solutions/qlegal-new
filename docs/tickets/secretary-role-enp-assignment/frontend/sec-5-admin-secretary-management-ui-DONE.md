# SEC-5 Frontend: Admin Secretary Management UI

## Goal

Add admin UI for creating secretary accounts, displaying the one-time temporary password, and assigning/unassigning ENPs.

## Files

- Modify: `apps/web/features/navigation/nav-config.ts`
- Modify: `apps/web/features/admin/api/admin.hooks.ts`
- Create: `apps/web/app/(admin)/admin/secretaries/page.tsx`
- Create: `apps/web/app/(admin)/admin/secretaries/[secretaryId]/assignments/page.tsx`
- Create: `apps/web/features/admin/components/admin-secretaries-content.tsx`
- Create: `apps/web/features/admin/components/admin-secretary-assignments-content.tsx`

## Steps

- [ ] Add an admin nav item for `/admin/secretaries` visible to `admin` and `super_admin` unless product chooses superadmin-only.
- [ ] Add TanStack/oRPC hooks for secretary list/create/deactivate/assign/unassign/assignable ENP queries, matching current `admin.hooks.ts` style.
- [ ] Add thin App Router pages that only set metadata/header and render feature components.
- [ ] Build `AdminSecretariesContent` with create dialog, name/email fields, one-time temporary password panel, copy action, table, status badges, assigned ENP badges, manage action, deactivate action, empty/loading/error states, and toast handling.
- [ ] Build `AdminSecretaryAssignmentsContent` with back/reset/save controls, search, 10-row pagination, row checkboxes, select-visible checkbox, selected/added/removed badges, and save logic that mutates only changed ENP IDs.
- [ ] Disable manage/deactivate actions for inactive secretary accounts.
- [ ] Reuse theme tokens and shadcn components; do not introduce hard-coded palettes.

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Manual checks:

- `/admin/secretaries` renders in the admin shell.
- Creating a secretary shows the temporary password once.
- Assignment search, select visible, reset, save, and pagination work.
- Nav visibility matches backend role policy.

## Commit And Rename

```bash
git add apps/web/features/navigation/nav-config.ts apps/web/features/admin/api/admin.hooks.ts 'apps/web/app/(admin)/admin/secretaries' apps/web/features/admin/components/admin-secretaries-content.tsx apps/web/features/admin/components/admin-secretary-assignments-content.tsx
git commit -m "feat: add admin secretary management ui"
git mv docs/tickets/secretary-role-enp-assignment/frontend/sec-5-admin-secretary-management-ui.md docs/tickets/secretary-role-enp-assignment/frontend/sec-5-admin-secretary-management-ui-DONE.md
git add docs/tickets/secretary-role-enp-assignment/frontend/sec-5-admin-secretary-management-ui-DONE.md
git commit -m "docs: mark admin secretary ui ticket done"
```

