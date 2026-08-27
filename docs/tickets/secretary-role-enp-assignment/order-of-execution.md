# Secretary Role And ENP Assignment Order Of Execution

Run tickets in this order. Each ticket has its own verification and commit command. After the commit lands, rename that ticket from `sec-N-...md` to `sec-N-...-DONE.md`.

## Backend Batch

1. `backend/sec-1-role-session-and-assignment-schema.md`
   - Adds `secretary` to the DB/session role spine and creates `secretaryEnpAssignments`.
   - Commit: `feat: add secretary role and assignment schema`

2. `backend/sec-2-admin-secretary-management-api.md`
   - Adds admin contracts and backend service/controller logic for creating, listing, deactivating, assigning, and unassigning secretary accounts.
   - Commit: `feat: add admin secretary management api`

3. `backend/sec-3-secretary-readonly-api.md`
   - Adds secretary read-only contracts, module, controller, and scoped service queries.
   - Commit: `feat: add secretary read-only api`

4. `backend/sec-4-secretary-messaging-permissions.md`
   - Extends messaging authorization so secretary users can message only connected clients derived from active ENP assignments.
   - Commit: `feat: allow scoped secretary client messaging`

## Frontend Batch

5. `frontend/sec-5-admin-secretary-management-ui.md`
   - Adds admin hooks, nav, list/create UI, and ENP assignment UI.
   - Commit: `feat: add admin secretary management ui`

6. `frontend/sec-6-secretary-routing-shell.md`
   - Adds secretary redirects, layout guard, nav config, and sidebar shell.
   - Commit: `feat: add secretary routing and shell`

7. `frontend/sec-7-secretary-readonly-screens.md`
   - Adds secretary API hooks and read-only overview, request, ENB access, registry, reports, and messages pages.
   - Commit: `feat: add secretary read-only console`

8. `frontend/sec-8-integration-hardening.md`
   - Runs full backend/frontend checks, verifies route and role consistency, fixes drift, and documents any blocked manual verification.
   - Commit: `chore: harden secretary role integration`

## Completion Checklist

- [ ] All backend tickets renamed with `-DONE`.
- [ ] All frontend tickets renamed with `-DONE`.
- [ ] `pnpm --filter @repo/contracts typecheck` passes.
- [ ] `pnpm --filter @repo/backend typecheck` passes.
- [ ] `pnpm --filter @repo/backend test -- admin secretary messages effective-app-role` passes or blocked reason is documented.
- [ ] `pnpm --filter @repo/web typecheck` passes.
- [ ] `pnpm --filter @repo/web lint` passes.
- [ ] Manual flows verified: admin creates secretary, password shown once, ENPs assigned, secretary sees only assigned ENP data, secretary cannot mutate notarization records, secretary can message only allowed clients.

