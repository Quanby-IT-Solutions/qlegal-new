# SEC-1 Backend: Role, Session, And Assignment Schema

## Goal

Add `secretary` as a real platform/session role and create the active ENP assignment model that all later access checks consume.

## Files

- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<generated>_secretary_role_assignments.sql`
- Modify: `apps/backend/src/common/session/qlegal-session.types.ts`
- Modify: `apps/backend/src/common/session/session-context.service.ts` only if inferred types require it
- Modify: `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.spec.ts`
- Modify: `apps/web/features/navigation/nav-config.ts` only for shared role type unblock if backend typecheck exposes contract fallout

## Steps

- [ ] Extend `users.platformRole` in `packages/db/src/schema.ts` from `"none" | "admin" | "super_admin" | "sub_org_admin"` to include `"secretary"`.
- [ ] Add `secretaryEnpAssignments` with `id`, `secretaryUserId`, `enpUserId`, `createdByUserId`, `deactivatedByUserId`, `deactivatedAt`, `createdAt`, and `updatedAt`.
- [ ] Add indexes for `secretaryUserId`, `enpUserId`, active secretary lookups, and a partial unique index enforcing one active `(secretary_user_id, enp_user_id)` pair.
- [ ] Register `secretaryEnpAssignments` in schema relations and exported schema object.
- [ ] Add `"secretary"` to `QlegalRole`.
- [ ] Update `effectiveAppRole` and `qlegalRoleFromProfiles` so `platformRole === "secretary"` wins before ENP/client profile fallback.
- [ ] Add tests proving secretary role precedence over ENP/client profiles and mapping into `QlegalRole`.
- [ ] Generate the Drizzle migration with `pnpm db:generate`.

## Verification

Run:

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/backend test -- effective-app-role
pnpm --filter @repo/backend typecheck
```

## Commit And Rename

```bash
git add packages/db/src/schema.ts packages/db/src/migrations apps/backend/src/common/session apps/backend/src/modules/v1/auth-profile/lib
git commit -m "feat: add secretary role and assignment schema"
git mv docs/tickets/secretary-role-enp-assignment/backend/sec-1-role-session-and-assignment-schema.md docs/tickets/secretary-role-enp-assignment/backend/sec-1-role-session-and-assignment-schema-DONE.md
git add docs/tickets/secretary-role-enp-assignment/backend/sec-1-role-session-and-assignment-schema-DONE.md
git commit -m "docs: mark secretary role schema ticket done"
```

