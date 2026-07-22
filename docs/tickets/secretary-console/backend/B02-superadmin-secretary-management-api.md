# B02 Superadmin Secretary Management API

## Goal

Add superadmin-only APIs for creating secretary accounts with generated temporary passwords, listing secretary accounts, deactivating secretary accounts, and managing ENP assignments.

## Files To Create Or Modify

- Modify `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- Modify `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify `apps/backend/src/modules/v1/admin/admin.service.ts`
- Create or modify `apps/backend/src/modules/v1/admin/admin.service.spec.ts`
- Modify `apps/backend/src/modules/v1/admin/admin.module.ts` if new providers are introduced

## Requirements

- Load `nestjs-framework`, `orpc-contracts`, `better-auth`, `security-hardening`, and `testing-strategies` before implementation.
- Add contract schemas for:
  - secretary account summary
  - secretary assignment summary
  - create secretary input
  - create secretary output with one-time temporary password
  - assign ENPs input
  - unassign ENP input
  - deactivate secretary input
- Add admin contract endpoints:
  - `GET /admin/secretaries`
  - `POST /admin/secretaries`
  - `POST /admin/secretaries/assign`
  - `POST /admin/secretaries/unassign`
  - `POST /admin/secretaries/deactivate`
- Require authenticated `super_admin` for every secretary-management endpoint.
- Reject `admin` and `sub_org_admin` callers even though they can access other admin endpoints.
- Create secretary accounts as email/password Better Auth users, not Google OAuth users.
- Generate a temporary password server-side and return it only in the create response.
- Store no plaintext password in app tables or audit payloads.
- Set `users.platformRole` to `"secretary"` after creating the auth user.
- Reject duplicate active secretary emails with a clear conflict error.
- Reject assignment if the secretary user does not have `platformRole === "secretary"`.
- Reject assignment if the ENP user does not have a certified/active ENP profile.
- Soft deactivate assignment rows by setting `deactivatedAt`, `deactivatedByUserId`, and `updatedAt`.
- Soft deactivate secretary account by setting `users.deletedAt` or the project’s existing soft-delete helper, and deactivate all active assignments.
- Write audit events for create, assign, unassign, and deactivate.

## Implementation Notes

- Reuse the existing Better Auth email/password path used by dev operator bootstrap where practical. Keep the creation helper private to `AdminService` unless multiple modules need it.
- Use cryptographically strong temporary password generation, for example Node `crypto.randomBytes`, with at least 16 URL-safe characters.
- Do not include the generated password in logs, audit events, error messages, or snapshots.
- Add a private `assertSuperAdmin(actorUserId)` helper or equivalent controller-level role check that verifies the actor’s persisted `platformRole`.
- Assignment APIs should be idempotent:
  - assigning an already-active ENP returns the active assignment
  - unassigning an inactive/missing assignment returns success with no active assignment
- Return assigned ENPs with id, name, email, certificate status, and active assignment timestamp.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/contracts test
pnpm --filter @repo/backend test -- admin
pnpm --filter @repo/backend typecheck
```

Manual verification:

- Sign in as superadmin and create a secretary.
- Confirm the response includes exactly one generated temporary password.
- Confirm the generated password is not present in `audit_events`.
- Try the same mutation as `admin` and confirm it is rejected.
- Assign a certified ENP and confirm the assignment appears in the list response.
- Try assigning a client user as ENP and confirm it is rejected.

## Done Criteria

- Superadmin can create and manage secretary accounts and assignments through oRPC.
- Non-superadmin admin roles cannot use secretary-management APIs.
- Assignment mutations are audited without storing passwords.
- Backend and contract tests pass.
- Relevant changes are committed with a focused message such as `feat: implement B02 secretary management api`.
