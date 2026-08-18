# Sub-Org Secretary Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move secretary management from superadmin ENP assignment to sub-org-admin-owned secretary creation, where each secretary automatically covers every ENP in their sub-organization.

**Architecture:** Keep `users.platformRole = "secretary"` as the role marker, make `secretary_sub_org_memberships` the source of secretary scope, and treat `secretary_enp_assignments` as deprecated legacy data. Secretary console reads should derive ENP scope by joining `secretary_sub_org_memberships -> enp_profiles.sub_org_id`, while sub-org admins create/deactivate/list secretaries only inside their allowed `QlegalSessionContext.subOrgIds`.

**Tech Stack:** Turborepo, pnpm, Drizzle ORM + PostgreSQL, Better Auth credential accounts, NestJS, oRPC, Next.js App Router, TanStack Query, shadcn/ui, Tailwind CSS v4.

**Spec:** User request on 2026-08-18: “sub org admin should be the one creating their secretary so we will remove the creation of secretary and assigning of enps in the superadmin page. the assigning of enp will be automatic for all the enp in their sub org then sub org admin will create the secretary”.

## Global Constraints

- Use `pnpm`, never npm/yarn.
- Use project skills before implementation: `drizzle-postgres`, `orpc-contracts`, `nestjs-framework`, `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `testing-strategies`.
- Do not create app barrel files.
- Do not create type-only files under `apps/`.
- App Router pages stay thin; business logic belongs in `features/`, `services/`, or backend modules.
- Use `size-*` Tailwind utilities for equal width/height.
- Preserve unrelated worktree changes.
- Do not drop `secretary_enp_assignments` in the same change unless a production data migration/backout has been approved.

---

## Current State Map

- `packages/db/src/schema.ts`
  - Existing legacy table: `secretaryEnpAssignments`.
  - Existing desired scope table: `secretarySubOrgMemberships`.
  - ENP tenant source: `enpProfiles.subOrgId`.
- `apps/backend/src/common/session/session-context.service.ts`
  - Currently derives sub-org ids from owned sub-orgs plus ENP/client profiles.
  - It does not include `secretarySubOrgMemberships`, so secretary requests cannot rely on `qlegal.subOrgIds` yet.
- `apps/backend/src/modules/v1/admin/admin.controller.ts`
  - Currently exposes `listSecretaries`, `createSecretary`, `deactivateSecretary`, `listSecretaryAssignableEnps`, `assignSecretaryEnp`, and `unassignSecretaryEnp` under `v1.admin`.
- `apps/backend/src/modules/v1/admin/admin.service.ts`
  - `createSecretary()` already writes `secretarySubOrgMemberships` when called by a tenant-scoped `sub_org_admin`.
  - `listSecretaries()` still reports legacy ENP assignments.
  - Assignment mutators still write `secretaryEnpAssignments`.
- `apps/backend/src/modules/v1/secretary/secretary.service.ts`
  - `listAssignedEnps()` currently reads only `secretaryEnpAssignments`.
- `apps/backend/src/modules/v1/messages/lib/assert-client-ena-dm-allowed.ts`
  - Secretary client messaging scope currently reads only `secretaryEnpAssignments`.
- `packages/contracts/src/modules/v1/admin/admin.schema.ts` and `.contract.ts`
  - Admin secretary schemas and ENP assignment contracts are still modeled around per-ENP assignment.
- `apps/web/features/admin/components/admin-secretaries-content.tsx`
  - Allows creating secretaries from `/admin/secretaries`.
  - Shows “Assigned ENPs” and links to per-secretary assignment management.
- `apps/web/features/admin/components/admin-secretary-assignments-content.tsx`
  - Entire screen is obsolete for the new product model.
- `apps/web/features/navigation/nav-config.ts` and `apps/web/features/navigation/components/admin-sidebar-shell.tsx`
  - Show “Secretaries” to `admin`, `super_admin`, and `sub_org_admin`.

## Target Behavior

- Only `sub_org_admin` can create secretary accounts in the admin UI.
- Superadmin/admin no longer have a secretary creation page or ENP assignment page.
- A newly created secretary is immediately a member of the sub-org admin’s sub-org via `secretary_sub_org_memberships`.
- A secretary’s visible ENPs are all non-deleted users with `enp_profiles.sub_org_id` in that secretary’s active sub-org memberships.
- When ENPs are added to or removed from the sub-org, secretary scope updates automatically without assignment rows.
- Secretary direct messaging permission uses the same sub-org-derived ENP scope.
- Legacy `secretary_enp_assignments` rows are ignored for primary behavior after the migration task, but kept in schema for rollback/reporting until separately removed.

---

### Task 1: Add Secretary Sub-Org Scope To Session Context

**Files:**
- Modify: `apps/backend/src/common/session/session-context.service.ts`
- Test: `apps/backend/src/common/session/session-context.service.spec.ts` if present; otherwise add focused tests in the nearest existing session-context test file.

**Interfaces:**
- Consumes: `secretarySubOrgMemberships.secretaryUserId`, `secretarySubOrgMemberships.subOrgId`.
- Produces: `QlegalSessionContext.subOrgIds` includes secretary memberships for users with `platformRole === "secretary"`.

- [ ] **Step 1: Write the failing test**

Add a test case that creates/mocks:

```ts
const userRow = {
	deletedAt: null,
	platformRole: "secretary",
	complianceAuditAccess: false,
}
const secretaryMembershipRows = [{ subOrgId: "firm-sub-org-1" }, { subOrgId: "firm-sub-org-2" }]
```

Expected resolved context:

```ts
expect(context).toMatchObject({
	userId: "secretary-user-1",
	role: "secretary",
	subOrgIds: ["firm-sub-org-1", "firm-sub-org-2"],
})
```

- [ ] **Step 2: Run the targeted test**

Run: `pnpm --filter @repo/backend test -- session-context.service`

Expected before implementation: FAIL because secretary memberships are not selected.

- [ ] **Step 3: Implement the session lookup**

In `session-context.service.ts`, import `secretarySubOrgMemberships`:

```ts
import { clientProfiles, enpProfiles, secretarySubOrgMemberships, subOrgs, users } from "@repo/db/schema"
```

Extend the profile/sub-org lookup:

```ts
let secretaryMembershipRows: Array<{ subOrgId: string }> = []

;[enpRows, clientRows, ownedRows, secretaryMembershipRows] = await Promise.all([
	db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
	db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
	db
		.select({ id: subOrgs.id })
		.from(subOrgs)
		.where(and(eq(subOrgs.ownerId, userId), isNull(subOrgs.deletedAt))),
	db
		.select({ subOrgId: secretarySubOrgMemberships.subOrgId })
		.from(secretarySubOrgMemberships)
		.where(eq(secretarySubOrgMemberships.secretaryUserId, userId)),
])
```

Add memberships to the set:

```ts
for (const r of secretaryMembershipRows) {
	subOrgIdSet.add(r.subOrgId)
}
```

- [ ] **Step 4: Verify**

Run: `pnpm --filter @repo/backend test -- session-context.service`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/common/session/session-context.service.ts apps/backend/src/common/session/session-context.service.spec.ts
git commit -m "fix: include secretary sub-org scope in sessions"
```

---

### Task 2: Switch Secretary Console Data Scope From Assignment Rows To Sub-Org Memberships

**Files:**
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`

**Interfaces:**
- Consumes: secretary user id.
- Produces: `listAssignedEnps(secretaryUserId, requestedEnpUserId?)` returns all ENPs in the secretary’s sub-org memberships.

- [ ] **Step 1: Write failing tests for automatic ENP coverage**

Add tests for:

```ts
it("lists every active ENP in the secretary's sub-org memberships")
it("filters requested ENP only after applying secretary sub-org scope")
it("returns an empty list when requested ENP is outside the secretary sub-org")
```

Mock rows equivalent to:

```ts
[
	{
		id: "enp-1",
		name: "ENP One",
		email: "enp1@example.com",
		subOrgId: "firm-sub-org-1",
		membershipId: "membership-1",
		membershipCreatedAt: new Date("2026-08-18T00:00:00.000Z"),
	},
]
```

Expected output keeps the current contract shape:

```ts
expect(result).toEqual([
	{
		id: "enp-1",
		name: "ENP One",
		email: "enp1@example.com",
		assignmentId: "membership-1",
		assignedAt: "2026-08-18T00:00:00.000Z",
	},
])
```

- [ ] **Step 2: Run targeted tests**

Run: `pnpm --filter @repo/backend test -- secretary.service`

Expected before implementation: FAIL because service reads `secretaryEnpAssignments`.

- [ ] **Step 3: Replace `listAssignedEnps()` query**

Import `secretarySubOrgMemberships` and `subOrgs`; remove `secretaryEnpAssignments` from this service unless still needed by tests.

Use this query shape:

```ts
const rows = await this.database
	.select({
		id: users.id,
		name: users.name,
		email: users.email,
		assignmentId: secretarySubOrgMemberships.id,
		assignedAt: secretarySubOrgMemberships.createdAt,
	})
	.from(secretarySubOrgMemberships)
	.innerJoin(enpProfiles, eq(enpProfiles.subOrgId, secretarySubOrgMemberships.subOrgId))
	.innerJoin(users, eq(users.id, enpProfiles.userId))
	.where(
		and(
			eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
			isNull(users.deletedAt)
		)
	)
	.orderBy(users.name)
```

Keep the existing `requestedEnpUserId` filter after query or add it to the `where` clause. Preserve the return fields so the frontend secretary filters do not need contract churn in this task.

- [ ] **Step 4: Verify all secretary service behavior**

Run: `pnpm --filter @repo/backend test -- secretary.service`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/secretary/secretary.service.ts apps/backend/src/modules/v1/secretary/secretary.service.spec.ts
git commit -m "fix: derive secretary ENP scope from sub-org"
```

---

### Task 3: Move Secretary Management API To Sub-Org Admin Semantics

**Files:**
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.spec.ts`

**Interfaces:**
- Keeps: `v1.admin.listSecretaries`, `v1.admin.createSecretary`, `v1.admin.deactivateSecretary`.
- Removes from UI use and deprecates/removes from contract if no other caller exists: `listSecretaryAssignableEnps`, `assignSecretaryEnp`, `unassignSecretaryEnp`.
- Produces: `AdminSecretary.subOrgId`, `AdminSecretary.subOrgName`, `coveredEnpCount`.

- [ ] **Step 1: Update contract tests/types first**

Change `AdminSecretarySchema` from assignment-count semantics to sub-org semantics:

```ts
export const AdminSecretarySchema = z.object({
	id: z.string(),
	email: z.string().email(),
	name: z.string(),
	role: z.literal("secretary"),
	isActive: z.boolean(),
	subOrgId: z.string(),
	subOrgName: z.string(),
	coveredEnpCount: z.number().int().nonnegative(),
	createdAt: z.string(),
})
```

Change `AdminCreateSecretaryInputSchema` to remain name/email only, because the sub-org is derived from session scope:

```ts
export const AdminCreateSecretaryInputSchema = z.object({
	name: z.string().trim().min(1).max(255),
	email: z.string().trim().email().max(255),
})
```

Remove `AdminSecretaryAssignmentSchema`, `AdminAssignableEnpSchema`, and `AdminSecretaryAssignmentInputSchema` exports only if TypeScript confirms no remaining non-test imports after frontend cleanup. If a phased rollout is safer, mark their contracts deprecated in comments and remove route handlers from the web hooks first.

- [ ] **Step 2: Add backend service tests**

Add/modify tests:

```ts
it("lets a sub-org admin create a secretary in their single sub-org")
it("rejects secretary creation when actor is not tenant-scoped")
it("rejects secretary creation when sub-org admin has zero or multiple sub-org ids")
it("lists only secretaries in the sub-org admin's sub-org")
it("reports coveredEnpCount from current enp_profiles rows")
it("deactivates a secretary only when they belong to the sub-org admin's sub-org")
```

Use a tenant context fixture:

```ts
const subOrgAdminCtx = {
	userId: "sub-org-admin-1",
	sessionId: "session-1",
	role: "sub_org_admin",
	subOrgIds: ["firm-sub-org-1"],
	complianceAuditAccess: false,
} satisfies QlegalSessionContext
```

- [ ] **Step 3: Run tests to verify failure**

Run: `pnpm --filter @repo/backend test -- admin.service`

Expected before implementation: FAIL on new sub-org fields and role restrictions.

- [ ] **Step 4: Add explicit single-sub-org resolver**

In `AdminService`, add:

```ts
private requireSingleSubOrgAdminScope(ctx: QlegalSessionContext | null | undefined): string {
	if (ctx?.role !== "sub_org_admin") {
		throw new ForbiddenException("Only sub-organization admins can manage secretaries")
	}
	if (ctx.subOrgIds.length !== 1) {
		throw new ForbiddenException("Secretary management requires exactly one sub-organization")
	}
	return ctx.subOrgIds[0]
}
```

- [ ] **Step 5: Rewrite secretary DTO mapping**

Replace `toAdminSecretary(row, assignments)` with input including sub-org and ENP count:

```ts
private toAdminSecretary(input: {
	user: Pick<typeof users.$inferSelect, "id" | "name" | "email" | "deletedAt" | "createdAt">
	subOrgId: string
	subOrgName: string
	coveredEnpCount: number
}): AdminSecretary {
	return {
		id: input.user.id,
		email: input.user.email,
		name: input.user.name,
		role: "secretary",
		isActive: input.user.deletedAt === null,
		subOrgId: input.subOrgId,
		subOrgName: input.subOrgName,
		coveredEnpCount: input.coveredEnpCount,
		createdAt: input.user.createdAt.toISOString(),
	}
}
```

- [ ] **Step 6: Rewrite `listSecretaries()`**

Require single sub-org admin scope. Query `users -> secretarySubOrgMemberships -> subOrgs`, then count ENPs for that sub-org:

```ts
const subOrgId = this.requireSingleSubOrgAdminScope(ctx)
const rows = await db
	.select({
		user: users,
		subOrgId: secretarySubOrgMemberships.subOrgId,
		subOrgName: subOrgs.name,
	})
	.from(secretarySubOrgMemberships)
	.innerJoin(users, eq(users.id, secretarySubOrgMemberships.secretaryUserId))
	.innerJoin(subOrgs, eq(subOrgs.id, secretarySubOrgMemberships.subOrgId))
	.where(and(eq(secretarySubOrgMemberships.subOrgId, subOrgId), eq(users.platformRole, "secretary")))
	.orderBy(desc(users.createdAt))
```

Compute `coveredEnpCount` once:

```ts
const [{ value: coveredEnpCount } = { value: 0 }] = await db
	.select({ value: count() })
	.from(enpProfiles)
	.innerJoin(users, eq(users.id, enpProfiles.userId))
	.where(and(eq(enpProfiles.subOrgId, subOrgId), isNull(users.deletedAt)))
```

- [ ] **Step 7: Rewrite `createSecretary()`**

Replace `const subOrgIds = this.scopedSubOrgIds(ctx)` with:

```ts
const subOrgId = this.requireSingleSubOrgAdminScope(ctx)
```

Insert exactly one membership:

```ts
await tx.insert(secretarySubOrgMemberships).values({
	secretaryUserId: createdSecretaryUserId,
	subOrgId,
	createdByUserId: actorUserId,
	createdAt: now,
	updatedAt: now,
})
```

Audit with `subOrgId`:

```ts
await tx.insert(auditEvents).values({
	actorUserId,
	subOrgId,
	eventType: "sub_org_secretary_created",
	targetTable: "users",
	targetId: createdSecretaryUserId,
	payload: { email },
})
```

Return `toAdminSecretary()` with `coveredEnpCount`.

- [ ] **Step 8: Rewrite `deactivateSecretary()` scope effects**

Require single sub-org admin scope. Check the secretary has a membership in that sub-org before soft-deleting. Do not update `secretaryEnpAssignments`; instead, soft-delete the user and audit:

```ts
eventType: "sub_org_secretary_deactivated"
targetTable: "users"
targetId: secretaryUserId
payload: { subOrgId }
```

- [ ] **Step 9: Remove or hard-deprecate per-ENP assignment endpoints**

Preferred if no active caller remains:

```ts
// Remove from adminContract:
listSecretaryAssignableEnps
assignSecretaryEnp
unassignSecretaryEnp
```

Remove corresponding controller methods and service methods:

```ts
listSecretaryAssignableEnps()
assignSecretaryEnp()
unassignSecretaryEnp()
```

If TypeScript reveals external callers that cannot be changed in the same branch, keep backend methods temporarily but restrict them to `@Roles("super_admin")` and return `FORBIDDEN` with message:

```ts
"Per-ENP secretary assignment is deprecated; secretary scope is managed by sub-organization membership."
```

- [ ] **Step 10: Verify**

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend test -- admin.service
pnpm --filter @repo/backend test -- admin.controller
pnpm --filter @repo/backend typecheck
```

Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add packages/contracts/src/modules/v1/admin apps/backend/src/modules/v1/admin
git commit -m "feat: scope secretary management to sub-org admins"
```

---

### Task 4: Update Secretary Messaging Authorization To Sub-Org Scope

**Files:**
- Modify: `apps/backend/src/modules/v1/messages/lib/assert-client-ena-dm-allowed.ts`
- Modify: `apps/backend/src/modules/v1/messages/lib/assert-client-ena-dm-allowed.spec.ts`

**Interfaces:**
- Consumes: secretary user id, client user id.
- Produces: secretary/client messaging is allowed when the client is connected to any appointment, document review, ENB access request, or quicksign principal record for an ENP in the secretary’s sub-org membership.

- [ ] **Step 1: Write failing tests**

Rename old assignment-focused tests to sub-org wording and add:

```ts
it("allows a secretary to message a client connected through an appointment with an ENP in the secretary sub-org")
it("denies a secretary when the connected ENP belongs to another sub-org")
```

Mock query joins to use `secretarySubOrgMemberships` and `enpProfiles`.

- [ ] **Step 2: Run tests to verify failure**

Run: `pnpm --filter @repo/backend test -- assert-client-ena-dm-allowed`

Expected before implementation: FAIL because code reads `secretaryEnpAssignments`.

- [ ] **Step 3: Replace helper joins**

Import:

```ts
secretarySubOrgMemberships,
```

For appointment access, use this shape:

```ts
const [row] = await db
	.select({ id: appointments.id })
	.from(secretarySubOrgMemberships)
	.innerJoin(enpProfiles, eq(enpProfiles.subOrgId, secretarySubOrgMemberships.subOrgId))
	.innerJoin(appointments, eq(appointments.enpUserId, enpProfiles.userId))
	.where(
		and(
			eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
			eq(appointments.clientUserId, clientUserId)
		)
	)
	.limit(1)
```

Apply the same `secretarySubOrgMemberships -> enpProfiles` join pattern to document reviews, ENB access requests, and quicksign projects.

Update forbidden copy:

```ts
const SECRETARY_DM_FORBIDDEN_MESSAGE =
	"Secretary direct messaging is limited to clients connected to an ENP in the secretary's sub-organization."
```

- [ ] **Step 4: Verify**

Run: `pnpm --filter @repo/backend test -- assert-client-ena-dm-allowed`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/messages/lib/assert-client-ena-dm-allowed.ts apps/backend/src/modules/v1/messages/lib/assert-client-ena-dm-allowed.spec.ts
git commit -m "fix: authorize secretary messages by sub-org scope"
```

---

### Task 5: Replace Admin Secretary UI With Sub-Org Admin Secretary UI

**Files:**
- Modify: `apps/web/features/navigation/nav-config.ts`
- Modify: `apps/web/features/navigation/components/admin-sidebar-shell.tsx`
- Modify: `apps/web/app/(admin)/admin/secretaries/page.tsx`
- Modify: `apps/web/features/admin/components/admin-secretaries-content.tsx`
- Delete: `apps/web/app/(admin)/admin/secretaries/[secretaryId]/assignments/page.tsx`
- Delete: `apps/web/features/admin/components/admin-secretary-assignments-content.tsx`
- Modify: `apps/web/features/admin/api/admin.hooks.ts`

**Interfaces:**
- Consumes: `AdminSecretary` with `subOrgName` and `coveredEnpCount`.
- Produces: `/admin/secretaries` is available only to `sub_org_admin`.

- [ ] **Step 1: Update navigation tests if present**

Expected nav behavior:

```ts
expect(getNavItemsByRole("sub_org_admin").some(item => item.href === "/admin/secretaries")).toBe(true)
expect(getNavItemsByRole("super_admin").some(item => item.href === "/admin/secretaries")).toBe(false)
expect(getNavItemsByRole("admin").some(item => item.href === "/admin/secretaries")).toBe(false)
```

- [ ] **Step 2: Run frontend/navigation tests**

Run: `pnpm --filter @repo/web test -- nav-config`

If this repo has no matching test script, run `pnpm --filter @repo/web typecheck` after implementation and record that no focused web test script exists.

- [ ] **Step 3: Restrict navigation**

In `nav-config.ts`, change:

```ts
{
	label: "Secretaries",
	href: "/admin/secretaries" as Route,
	roles: ["sub_org_admin"],
}
```

`admin-sidebar-shell.tsx` can keep the `/admin/secretaries` icon mapping because sub-org admins still use it.

- [ ] **Step 4: Restrict the page**

In `apps/web/app/(admin)/admin/secretaries/page.tsx`, change the guard:

```tsx
if (profile?.role !== "sub_org_admin") {
	return <AdminForbidden />
}
```

Update copy:

```tsx
<PageHeader
	title="Secretaries"
	description="Create secretary accounts for your sub-organization. They automatically cover all ENPs in your sub-organization."
 />
```

- [ ] **Step 5: Remove assignment route and component**

Delete:

```bash
git rm 'apps/web/app/(admin)/admin/secretaries/[secretaryId]/assignments/page.tsx'
git rm apps/web/features/admin/components/admin-secretary-assignments-content.tsx
```

- [ ] **Step 6: Simplify admin hooks**

Remove imports and hooks:

```ts
AdminAssignableEnp
AdminSecretaryAssignment
AdminSecretaryAssignmentInput
useAdminSecretaryAssignableEnpsQuery
useAssignAdminSecretaryEnpMutation
useUnassignAdminSecretaryEnpMutation
```

In `useCreateAdminSecretaryMutation()`, invalidate only:

```ts
queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
```

In `useDeactivateAdminSecretaryMutation()`, invalidate only:

```ts
queryClient.invalidateQueries({ queryKey: api.admin.listSecretaries.key() })
```

- [ ] **Step 7: Simplify `AdminSecretariesContent`**

Remove:

```tsx
Link
Route
DropdownMenuSeparator
assignmentCount
Manage assignments
secretary.assignments
activeAssignmentCount
```

Replace KPI tiles:

```tsx
<KpiTile label="Secretaries" value={secretaries.length} />
<KpiTile label="Active" value={activeCount} />
<KpiTile label="Covered ENPs" value={secretaries[0]?.coveredEnpCount ?? 0} />
```

Replace the table header:

```tsx
<TableHead className="min-w-[14rem]">Secretary</TableHead>
<TableHead>Status</TableHead>
<TableHead>Sub-organization</TableHead>
<TableHead>Covered ENPs</TableHead>
<TableHead>Created</TableHead>
<TableHead className="text-right">Actions</TableHead>
```

Replace assignment cell with:

```tsx
<TableCell className="text-sm">{secretary.subOrgName}</TableCell>
<TableCell>
	<Badge variant="secondary">{secretary.coveredEnpCount}</Badge>
</TableCell>
```

Keep only the `Deactivate` dropdown action.

- [ ] **Step 8: Verify**

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/web/features/navigation apps/web/app/(admin)/admin/secretaries apps/web/features/admin apps/web/features/admin/api/admin.hooks.ts
git commit -m "feat: move secretary UI to sub-org admin"
```

---

### Task 6: Add Database Migration For Legacy Assignment Deprecation And Backfill

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/20260818120000_secretary_sub_org_scope/migration.sql`

**Interfaces:**
- Consumes: existing active `secretary_enp_assignments` for production backfill.
- Produces: `secretary_sub_org_memberships` rows for legacy secretaries based on assigned ENP sub-orgs.

- [ ] **Step 1: Write migration SQL**

Create:

```sql
insert into secretary_sub_org_memberships (
	id,
	secretary_user_id,
	sub_org_id,
	created_by_user_id,
	created_at,
	updated_at
)
select
	gen_random_uuid()::text,
	sea.secretary_user_id,
	ep.sub_org_id,
	sea.created_by_user_id,
	min(sea.created_at),
	now()
from secretary_enp_assignments sea
join enp_profiles ep on ep.user_id = sea.enp_user_id
join users secretary on secretary.id = sea.secretary_user_id
where
	sea.deactivated_at is null
	and ep.sub_org_id is not null
	and secretary.platform_role = 'secretary'
	and secretary.deleted_at is null
group by sea.secretary_user_id, ep.sub_org_id, sea.created_by_user_id
on conflict (secretary_user_id, sub_org_id) do nothing;
```

Do not drop `secretary_enp_assignments` in this migration.

- [ ] **Step 2: Add schema comment**

Above `secretaryEnpAssignments` in `schema.ts`, add:

```ts
/** @deprecated Secretary scope is now derived from secretarySubOrgMemberships + enpProfiles.subOrgId. */
```

- [ ] **Step 3: Generate/check migration metadata if the repo requires it**

Run: `pnpm --filter @repo/db generate`

If Drizzle generates a different folder name, keep the generated folder and move the SQL body into that generated migration.

- [ ] **Step 4: Verify schema**

Run:

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/db generate
```

Expected: PASS or no-op generation after the migration is aligned.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "chore: backfill secretary sub-org memberships"
```

---

### Task 7: End-To-End Verification And Cleanup

**Files:**
- Review all changed files.
- Remove stale exports from `packages/contracts/src/index.ts` if Task 3 removed assignment types.
- Remove stale imports found by `rg`.

**Interfaces:**
- Produces: fully typechecked repo with no UI references to per-ENP secretary assignment.

- [ ] **Step 1: Search for stale per-ENP assignment references**

Run:

```bash
rg -n "assignSecretaryEnp|unassignSecretaryEnp|listSecretaryAssignableEnps|AdminSecretaryAssignment|AdminAssignableEnp|secretaryEnpAssignments|secretary_enp_assignments|Manage assignments|Assigned ENPs" apps packages
```

Expected remaining matches:

```text
packages/db/src/schema.ts
packages/db/src/migrations/.../migration.sql
```

Backend test files may keep migration/legacy assertions only if explicitly named as legacy coverage.

- [ ] **Step 2: Run full validation**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm --filter @repo/backend test
pnpm --filter @repo/contracts test
```

If `@repo/contracts test` does not exist, run `pnpm --filter @repo/contracts typecheck` and record that contracts has no test script.

- [ ] **Step 3: Manual QA checklist**

With backend and web running:

```bash
pnpm --filter @repo/backend dev
pnpm --filter @repo/web dev
```

Verify:

- `super_admin` does not see “Secretaries” in admin navigation.
- `admin` does not see “Secretaries” in admin navigation.
- `sub_org_admin` sees “Secretaries”.
- `sub_org_admin` can create a secretary and gets a one-time temporary password.
- Created secretary can sign in and lands at `/secretary`.
- Secretary assigned-ENP filter lists all ENPs currently in the sub-org without manual assignment.
- Adding a new ENP to the sub-org makes that ENP visible to the secretary after refresh.
- Secretary cannot see ENPs outside the sub-org.
- Secretary messaging works only for clients connected to ENPs in the secretary’s sub-org.

- [ ] **Step 4: Commit final cleanup**

```bash
git add .
git commit -m "test: verify sub-org secretary workflow"
```

Only make this commit if Step 2 or Step 3 required cleanup changes. Otherwise do not create an empty commit.

---

## Rollout Notes

- Deploy migration before or with backend code so legacy secretary users get `secretary_sub_org_memberships` rows.
- Because `secretary_enp_assignments` is retained, rollback can restore the old backend/UI behavior without restoring dropped data.
- After one production cycle, create a separate cleanup plan to drop `secretary_enp_assignments` and remove any remaining deprecated exports.

## Self-Review

- Spec coverage: The plan removes superadmin/admin secretary UI access, removes manual ENP assignment UI/API usage, lets sub-org admins create secretaries, and derives secretary ENP scope automatically from sub-org membership.
- Placeholder scan: No `TBD`, generic “add tests”, or undefined implementation steps remain.
- Type consistency: `AdminSecretary` fields are consistently `subOrgId`, `subOrgName`, and `coveredEnpCount`; secretary console preserves `SecretaryAssignedEnp.assignmentId` as a compatibility alias for membership id.
