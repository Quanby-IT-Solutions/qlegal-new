# SEC-2 Backend: Admin Secretary Management API

## Goal

Add explicit admin APIs for secretary account lifecycle and ENP assignments, following the existing admin sub-org provisioning, controller, audit, and role-guard patterns.

## Files

- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- Modify: `packages/contracts/src/index.ts` if new exported types are required by web
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.spec.ts`

## Steps

- [ ] Add admin schemas for `AdminSecretary`, `AdminSecretaryAssignment`, `AdminCreateSecretaryInput`, `AdminCreateSecretaryResult`, `AdminAssignableEnp`, and assignment input.
- [ ] Add contract routes under `v1.admin`: `listSecretaries`, `createSecretary`, `deactivateSecretary`, `listSecretaryAssignableEnps`, `assignSecretaryEnp`, and `unassignSecretaryEnp`.
- [ ] Do not add `secretary` to `AdminAssignableUserRoleEnum`; use explicit secretary creation instead of generic role reassignment.
- [ ] Add controller methods with `@Implement(v1.admin...)`, `@Session()` for mutations, `@Req()` where tenant context is needed, and `@Roles("admin", "super_admin")` unless product restricts this to superadmin only.
- [ ] Implement secretary creation by lowercasing email, rejecting duplicate active users, creating a Better Auth-compatible email/password account, setting `platformRole: "secretary"`, auditing the action, and returning the temporary password only from the create result.
- [ ] Implement listing so the temporary password is never present outside the create response.
- [ ] Implement assign/unassign with active assignment idempotency, historical inactive rows preserved, and audit events only for state changes.
- [ ] Implement secretary deactivation by soft-deleting the secretary user and deactivating all active assignments in one transaction.
- [ ] Implement ENP eligibility using the current ENP truth source: non-deleted user plus complete/certified ENP profile or active SC commission status, matching the branch's existing ENP availability rules.
- [ ] Add tests for duplicate email, temporary password visibility, role authorization, non-secretary rejection, non-ENP rejection, idempotent assign, no-op unassign, and deactivate cascading assignments.

## Verification

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend test -- admin
pnpm --filter @repo/backend typecheck
```

## Commit And Rename

```bash
git add packages/contracts/src/modules/v1/admin packages/contracts/src/index.ts apps/backend/src/modules/v1/admin
git commit -m "feat: add admin secretary management api"
git mv docs/tickets/secretary-role-enp-assignment/backend/sec-2-admin-secretary-management-api.md docs/tickets/secretary-role-enp-assignment/backend/sec-2-admin-secretary-management-api-DONE.md
git add docs/tickets/secretary-role-enp-assignment/backend/sec-2-admin-secretary-management-api-DONE.md
git commit -m "docs: mark admin secretary api ticket done"
```

