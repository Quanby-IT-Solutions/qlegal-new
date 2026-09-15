# Secretary Role And ENP Assignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement the linked tickets task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a first-class `secretary` role that admins can create and assign to ENPs, with a read-only secretary console scoped only to active ENP assignments.

**Architecture:** Follow the current admin sub-org pattern instead of introducing a parallel auth system: contracts in `@repo/contracts`, role/session derivation through `QlegalSessionContext`, guarded NestJS oRPC controllers, Drizzle tables in `@repo/db`, TanStack Query hooks in `apps/web`, and thin App Router pages that render feature components. Secretary account creation should mirror the current `createDoconchainSubOrg` provisioning style where admin-created operator users are inserted with a platform role and audited, but secretary accounts should receive a one-time temporary password instead of a sub-org invite.

**Tech Stack:** Turborepo, pnpm, Drizzle ORM + PostgreSQL, Better Auth, NestJS, oRPC, Next.js App Router, TanStack Query, shadcn/ui, Tailwind CSS v4.

## Applicable Existing Patterns

- `apps/backend/src/modules/v1/admin/admin.controller.ts` already uses `@UseGuards(QlegalSessionGuard, RoleGuard)`, class-level `@Roles("admin", "super_admin")`, route-level overrides, `@Session()`, `@Req()`, and `runOrpcHandler()`. Secretary admin endpoints should use the same controller style.
- `apps/backend/src/modules/v1/admin/admin.service.ts#createDoconchainSubOrg` already provisions admin-created operator users, lowercases email, writes related tenant records in a transaction, sends an invite, and audits the action. Secretary creation should reuse the same transaction/audit posture but create a Better Auth password credential or call the repo's server-side auth helper, then return the generated password only from the create response.
- `apps/backend/src/common/session/qlegal-session.types.ts`, `session-context.service.ts`, and `auth-profile/lib/effective-app-role.ts` are the real role spine. Adding `secretary` only to `UserRoleEnum` is insufficient; the DB role type, session type, role derivation, and frontend nav role type all need updating.
- `packages/contracts/src/modules/v1/admin/admin.schema.ts` already contains `UserRoleEnum` with `secretary`, but `AdminAssignableUserRoleEnum` does not. Avoid enabling generic admin role reassignment to `secretary`; secretary accounts should be created through explicit secretary endpoints.
- `apps/web/features/auth/lib/admin-role.ts` already returns `/secretary`, but `navigate-after-auth.ts` still only branches admin/onboarding. Add secretary before onboarding.
- `apps/web/features/navigation/nav-config.ts` currently lacks `secretary` in `SiteRole` and has no secretary nav. Add a separate nav list rather than reusing ENP pages.
- Existing admin sub-org UI in `apps/web/features/admin/components/admin-sub-orgs-content.tsx` is the best UI reference for create dialogs, tables, loading/error states, mutations, and toast handling.

## Product Scope

- Admin/superadmin can create secretary accounts, list them, deactivate them, and assign/unassign ENPs.
- Secretary users land on `/secretary`.
- Secretary screens are read-only for notarization operations.
- The only secretary write permission is direct messaging to connected clients, and only when backend authorization derives the connection from active secretary-ENP assignments.
- Secretary data access is server-side scoped from active `secretaryEnpAssignments` rows; client input never expands scope.
- Secretary UI must use the target branch theme tokens and existing component variants. Do not copy hard-coded colors from other branches.

## Ticket Set

Implementation tickets are in `docs/tickets/secretary-role-enp-assignment/`.

Backend:

1. `backend/sec-1-role-session-and-assignment-schema.md`
2. `backend/sec-2-admin-secretary-management-api.md`
3. `backend/sec-3-secretary-readonly-api.md`
4. `backend/sec-4-secretary-messaging-permissions.md`

Frontend:

5. `frontend/sec-5-admin-secretary-management-ui.md`
6. `frontend/sec-6-secretary-routing-shell.md`
7. `frontend/sec-7-secretary-readonly-screens.md`
8. `frontend/sec-8-integration-hardening.md`

## Execution Rules

- Execute tickets in numeric order.
- Each ticket ends with a separate commit. Do not combine unrelated ticket commits.
- After a ticket is fully implemented and verified, rename the ticket file by appending `-DONE` before `.md`.
- Do not rename a ticket to `-DONE` when tests/typecheck have not run, unless the ticket explicitly records why verification was blocked.
- Preserve unrelated worktree changes. Current unrelated changes observed during planning: `apps/web/public/pdf.worker.min.mjs` and `packages/db/scripts/assert-disposable-database.ts`.

## Open Decisions

- Admin policy: current admin sub-org management allows both `admin` and `super_admin` for most platform org actions. Use `@Roles("admin", "super_admin")` for secretary management unless product explicitly restricts it to `super_admin`.
- Secretary read endpoints should return empty lists for unassigned `enpUserId` filters by default. Switch to `FORBIDDEN` only if product wants explicit denial UX.

