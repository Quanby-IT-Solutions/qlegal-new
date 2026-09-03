# Task 3 Report: Sub-Org Secretary Management

## Status

DONE_WITH_CONCERNS

## Delivered

- `listSecretaries`, `createSecretary`, and `deactivateSecretary` now require a `sub_org_admin` session with exactly one sub-organization.
- Secretary records expose `subOrgId`, `subOrgName`, and `coveredEnpCount`; the ENP count is derived from current active `enp_profiles` rows in that sub-organization.
- Secretary creation creates exactly one `secretarySubOrgMemberships` row and audits `sub_org_secretary_created` with the scoped `subOrgId`.
- Secretary deactivation verifies membership in the scoped sub-organization, soft-deletes only the user, and audits `sub_org_secretary_deactivated` with `{ subOrgId }`.
- The secretary list UI consumes the new sub-organization fields and no longer exposes the assignment-management action.
- Per-ENP assignment contract schemas and routes are retained temporarily and marked deprecated. Their controller handlers are restricted to `super_admin` and return `FORBIDDEN` with the required message: `Per-ENP secretary assignment is deprecated; secretary scope is managed by sub-organization membership.`

## Verification

- `pnpm --filter @repo/web typecheck`
- `pnpm --filter @repo/contracts typecheck`
- `pnpm --filter @repo/backend test -- admin.service`
- `pnpm --filter @repo/backend test -- admin.controller`
- `pnpm --filter @repo/backend typecheck`
- `git diff --check`

All commands passed. The admin service suite has 28 passing tests and 5 skipped legacy tests whose expectations are superseded by the sub-organization semantics.

## Concerns

- The direct legacy assignment page and hooks still call the deprecated procedures. They are why contract and service removal is deferred; the API handlers are hard-deprecated and cannot perform assignment mutations. Remove the page/hooks, legacy contract exports, controller methods, service methods, and skipped legacy tests during the planned UI cleanup.

## Fix Round 1

### Delivered

- Restored active coverage for duplicate active-email rejection and temporary-password behavior during scoped secretary creation using a `sub_org_admin` context.
- Kept skips limited to legacy per-ENP assignment behavior that is superseded by sub-organization membership.

### Verification

- `pnpm --filter @repo/backend test -- admin.service`

Command output: 1 suite passed; 30 tests passed and 3 legacy per-ENP tests skipped.
