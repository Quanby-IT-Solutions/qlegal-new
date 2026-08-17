# SEC-3 Backend: Secretary Read-Only API

## Goal

Expose secretary-only read endpoints for overview, requests, ENB access, registry, and reports, with every query scoped server-side by active assignments.

## Files

- Create: `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- Create: `packages/contracts/src/modules/v1/secretary/secretary.contract.ts`
- Modify: `packages/contracts/src/modules/v1/v1.contract.ts`
- Modify: `packages/contracts/src/index.ts` if exported types are needed by web
- Create: `apps/backend/src/modules/v1/secretary/secretary.module.ts`
- Create: `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- Create: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Create: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/app.module.ts`

## Steps

- [ ] Define bounded input schemas with `enpUserId`, `status`, `from`, `to`, `limit <= 100`, and `offset`.
- [ ] Define output schemas for assigned ENPs, overview metrics, appointments, document reviews, QuickSign projects, ENB access requests, registry acts, and reports.
- [ ] Register `secretaryContract` under `v1.secretary`.
- [ ] Add `SecretaryModule` to the v1 app module.
- [ ] Add `SecretaryController` with `@UseGuards(QlegalSessionGuard, RoleGuard)` and `@Roles("secretary")`.
- [ ] Implement `assignedEnps(secretaryUserId, requestedEnpUserId?)` from active `secretaryEnpAssignments` and non-deleted ENP users.
- [ ] Make unassigned filters return empty results unless product changes the policy to explicit `FORBIDDEN`.
- [ ] Implement all list/report methods with `inArray(..., enpIds)`, optional filters, pagination, safe file references only, and ISO date mapping.
- [ ] Add tests proving no assignments return empty/zero data, assigned ENP rows are visible, unassigned ENP rows are hidden, inactive assignments do not grant access, and role guard rejects non-secretaries.

## Verification

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend test -- secretary
pnpm --filter @repo/backend typecheck
```

## Commit And Rename

```bash
git add packages/contracts/src/modules/v1/secretary packages/contracts/src/modules/v1/v1.contract.ts packages/contracts/src/index.ts apps/backend/src/modules/v1/secretary apps/backend/src/modules/v1/app.module.ts
git commit -m "feat: add secretary read-only api"
git mv docs/tickets/secretary-role-enp-assignment/backend/sec-3-secretary-readonly-api.md docs/tickets/secretary-role-enp-assignment/backend/sec-3-secretary-readonly-api-DONE.md
git add docs/tickets/secretary-role-enp-assignment/backend/sec-3-secretary-readonly-api-DONE.md
git commit -m "docs: mark secretary read-only api ticket done"
```

