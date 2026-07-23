# B05 Secretary Audit And Test Hardening

## Goal

Close cross-feature permission gaps with regression tests proving secretaries cannot use admin or ENP operational authority, and that superadmin secretary-management actions are audited.

## Files To Create Or Modify

- Modify `apps/backend/src/shared/guards/role.guard.ts` if role guard behavior needs explicit secretary coverage
- Modify `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify `apps/backend/src/modules/v1/admin/admin.service.spec.ts`
- Modify `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- Modify `apps/backend/src/modules/v1/messages/messages.service.spec.ts`
- Modify selected operation tests for existing ENP mutation modules when required by discovered gaps

## Requirements

- Load `nestjs-framework`, `security-hardening`, and `testing-strategies` before implementation.
- Verify secretary cannot access admin-only endpoints.
- Verify secretary cannot access superadmin-only secretary management.
- Verify secretary cannot call ENP operational mutation endpoints for:
  - appointment approval/decline/quote/session actions
  - document review approval/rejection/quote actions
  - registry mutations
  - ENB access grant/refusal actions
  - QuickSign initiation/signing/notarization actions
- Verify secretary API cannot be forced to return unassigned ENP data through input filters.
- Verify assignment activation/deactivation immediately changes secretary API visibility.
- Verify audit events exist for:
  - secretary account creation
  - secretary deactivation
  - ENP assignment
  - ENP unassignment
- Verify audit payloads do not include generated temporary passwords.

## Implementation Notes

- Prefer focused service-level tests where controller/guard integration is already covered elsewhere.
- Add controller/guard tests only for routes whose authorization depends on `@Roles(...)` metadata.
- If an existing ENP mutation lacks a test harness, add a minimal test that exercises the authorization path without testing the business operation itself.
- Keep hardening changes scoped to authorization and audit behavior.
- Do not loosen existing admin, ENP, client, or compliance permissions to make secretary tests pass.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/backend test -- secretary
pnpm --filter @repo/backend test -- admin
pnpm --filter @repo/backend test -- messages
pnpm --filter @repo/backend test -- appointments
pnpm --filter @repo/backend test -- document-review-requests
pnpm --filter @repo/backend typecheck
pnpm lint
```

Expected:

- Authorization tests reject secretary access to non-secretary operations.
- Secretary positive-path read-only tests still pass.
- Audit tests prove secretary-management actions are recorded without password leakage.

## Done Criteria

- Regression tests cover secretary permission boundaries across admin, secretary, ENP operations, and messaging.
- Any discovered authorization gaps are fixed.
- Full relevant backend test set passes or blocked verification is documented in this ticket before renaming to `-done`.
- Relevant changes are committed with a focused message such as `test: harden secretary permissions`.
