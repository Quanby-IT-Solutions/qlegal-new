# B01 Secretary Role Schema And Session

## Goal

Add the `secretary` platform role, model active secretary-to-ENP assignments, and make authenticated sessions expose `secretary` as a first-class QLegal role without granting admin or ENP powers.

## Files To Create Or Modify

- Modify `packages/db/src/schema.ts`
- Create `packages/db/src/migrations/{generated}_secretary_role_assignments/migration.sql` through `pnpm db:generate`
- Modify `packages/contracts/src/modules/v1/shared/enums.ts`
- Modify `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts`
- Modify `apps/backend/src/common/session/qlegal-session.types.ts`
- Modify `apps/backend/src/common/session/session-context.service.ts`
- Modify `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.ts`
- Modify `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.spec.ts`
- Modify `apps/web/features/navigation/nav-config.ts`
- Modify `apps/web/features/auth/lib/admin-role.ts`

## Requirements

- Load `drizzle-postgres`, `orpc-contracts`, `nestjs-framework`, and `testing-strategies` before implementation.
- Extend `users.platformRole` from `"none" | "admin" | "super_admin" | "sub_org_admin"` to include `"secretary"`.
- Extend the public user role enum to include `"secretary"`.
- Extend effective session role types to include `"secretary"`.
- `effectiveAppRole()` must return `"secretary"` when `users.platformRole === "secretary"`, before checking ENP/client profiles.
- `qlegalRoleFromProfiles()` must return `"secretary"` when platform role is secretary.
- Secretaries must not pass existing `isAdminRole()` checks.
- Add `SiteRole` support for `secretary` without adding secretary items to admin, ENP, or client nav yet.
- Add `secretaryEnpAssignments` table in `packages/db/src/schema.ts`.
- Assignment rows must include:
  - `id`
  - `secretaryUserId`
  - `enpUserId`
  - `createdByUserId`
  - `deactivatedByUserId`
  - `deactivatedAt`
  - `createdAt`
  - `updatedAt`
- Use foreign keys to `users.id` for secretary, ENP, and actor columns.
- Add indexes for `secretaryUserId`, `enpUserId`, and active lookup by secretary/ENP.
- Prevent duplicate active assignment rows for the same secretary and ENP with a partial unique index in the SQL migration.

## Implementation Notes

- Follow existing Drizzle table style in `packages/db/src/schema.ts`; do not create a separate type-only file.
- The generated SQL migration should alter `users.platform_role` only if needed by the current schema approach. The column is text, so the primary migration work is the new assignment table and indexes.
- Add this partial unique index in the generated SQL migration:

```sql
create unique index secretary_enp_assignments_active_uidx
	on "qlegal_secretary_enp_assignments" ("secretary_user_id", "enp_user_id")
	where "deactivated_at" is null;
```

- Preserve existing `admin`, `super_admin`, `sub_org_admin`, ENP, and client role behavior.
- Update tests in `effective-app-role.spec.ts` to cover secretary precedence over ENP/client profiles and secretary fallback in `qlegalRoleFromProfiles()`.

## Tests Or Verification

Run:

```bash
pnpm db:generate
pnpm --filter @repo/contracts test
pnpm --filter @repo/backend test -- effective-app-role
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/web typecheck
```

Expected:

- Contract role enum tests pass.
- Effective role tests pass with secretary cases.
- Typecheck accepts `secretary` everywhere session/profile roles are consumed.

## Done Criteria

- `secretary` exists in DB, contract, backend session, and frontend role types.
- Active secretary-to-ENP assignments can be represented in the database.
- Secretary does not satisfy admin helpers.
- Role derivation tests include and pass for secretary.
- Relevant changes are committed with a focused message such as `feat: implement B01 secretary role schema`.
