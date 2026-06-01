# BE-01 — Compliance-access grant flag + guard + admin grant API

**Story:** S-01/S-02 foundation (Model B) · **Tags:** GF-16, GF-26
**Skill:** `better-auth`, `security-hardening`, `nestjs-framework`, `drizzle-postgres`
**Agent:** `backend-developer` · **Depends on:** none · **Blocks:** BE-04, BE-05, FE-01, FE-06

## Goal
Introduce the capability that replaces the old `sc_auditor` role: a per-user grant
`users.complianceAuditAccess`, surfaced on the session context, enforced by a new
`ComplianceAccessGuard`, and grantable/revocable by admins (audited). **No role enum
changes.**

## 1. DB column
`packages/db/src/schema.ts` — `users` table (~line 18). Add:
```ts
/** Grant for read-only data-sharing audit access (GF-16, GF-26). NOT a role. */
complianceAuditAccess: t.boolean("compliance_audit_access").notNull().default(false),
```
Generate + apply migration:
```bash
pnpm db:generate && pnpm db:migrate   # (db:push in dev)
```

## 2. Session context plumbing
- `apps/backend/src/common/session/qlegal-session.types.ts` — add to `QlegalSessionContext`:
  ```ts
  complianceAuditAccess: boolean
  ```
- `apps/backend/src/common/session/session-context.service.ts`:
  - In the user `select` (~line 64) add `complianceAuditAccess: users.complianceAuditAccess`.
  - Type the `userRow` shape accordingly (~line 57).
  - Include `complianceAuditAccess: userRow.complianceAuditAccess ?? false` in the
    returned context object (~line 116).
- `apps/backend/src/types/express-qlegal.d.ts` — no change if it references the type;
  verify it compiles.

## 3. Guard + decorator
New: `apps/backend/src/shared/guards/compliance-access.guard.ts`
```ts
import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common"
import type { Request } from "express"

/** Allows platform admins OR users holding the complianceAuditAccess grant. */
@Injectable()
export class ComplianceAccessGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>()
    const q = req.qlegalSessionContext
    if (!q?.userId) throw new ForbiddenException("Authentication required")
    if (q.role === "admin") return true
    if (q.complianceAuditAccess) return true
    throw new ForbiddenException("Compliance audit access not granted")
  }
}
```
> Used alongside `QlegalSessionGuard`: `@UseGuards(QlegalSessionGuard, ComplianceAccessGuard)`.
> No `@Roles` needed on the compliance module — the guard is the gate.

## 4. Expose grant on `/profile/me` (for the web guard)
The web RSC guard (FE-01) reads `/profile/me` → `UserProfile`. Surface the flag there:
- `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts` — add
  `complianceAuditAccess: z.boolean()` to the `UserProfile` schema (~line 17, next to `role`).
- The `/profile/me` service that builds `UserProfile` — populate it from
  `users.complianceAuditAccess` (or from the resolved session context). Default `false`.

## 5. Admin grant/revoke API (audited)
Extend the existing admin module (mirror `admin.service.ts:90` audit-write pattern).
- Contract (`packages/contracts/src/modules/v1/admin/admin.contract.ts`): add
  `setComplianceAccess` — `POST /admin/users/compliance-access`,
  input `{ userId: string, granted: boolean }`, output `AdminUserSchema` (or `{ ok: true }`).
- Schema (`admin.schema.ts`): `AdminSetComplianceAccessSchema = z.object({ userId: z.string().min(1), granted: z.boolean() })`.
  Add `complianceAuditAccess: z.boolean()` to `AdminUserSchema` so the users table reflects it.
- Controller/service: update `users.complianceAuditAccess`; write an `audit_events`
  row `eventType: "admin_compliance_access_changed"`, `targetTable: "users"`,
  `targetId: userId`, `payload: { granted, actorId }`.

## Acceptance criteria
- [ ] `users.compliance_audit_access` column exists; migration applies.
- [ ] `QlegalSessionContext.complianceAuditAccess` populated on every request.
- [ ] `ComplianceAccessGuard`: admin → allow; granted user → allow; everyone else → 403.
- [ ] Admin can grant/revoke via API; each change writes one `audit_events` row.
- [ ] `UserRoleEnum` / `QlegalRole` / `effective-app-role.ts` **unchanged** (no new role).
- [ ] `pnpm typecheck` passes.

## Notes
- The grant is the **only** thing an external SC-auditor account needs — provision
  them with the lowest role (`none`/`client`) + this flag (least privilege).
- Future scoping/expiry → migrate the boolean to a `compliance_grants` table; the
  guard is the single choke point to change.
