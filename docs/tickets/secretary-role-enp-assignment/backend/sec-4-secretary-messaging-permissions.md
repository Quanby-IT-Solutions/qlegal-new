# SEC-4 Backend: Secretary Messaging Permissions

## Goal

Allow secretary users to message connected clients only when the connection is derived from active assignments to the relevant ENP records.

## Files

- Modify: `apps/backend/src/modules/v1/messages/messages.service.ts`
- Modify: `apps/backend/src/modules/v1/messages/messages.service.spec.ts`
- Modify: `packages/contracts/src/modules/v1/messages/messages.schema.ts` only if peer search output/input needs a secretary context field
- Modify: `packages/contracts/src/modules/v1/messages/messages.contract.ts` only if a route contract change is unavoidable

## Steps

- [ ] Identify the existing peer search/conversation creation authorization path.
- [ ] Add secretary handling that derives allowed client IDs by joining active `secretaryEnpAssignments` to existing appointment/document review/QuickSign/business records.
- [ ] Ensure secretary users cannot search or start conversations with arbitrary clients, ENPs, admins, or other secretaries.
- [ ] Ensure secretary message permissions are revoked immediately when an assignment is deactivated.
- [ ] Keep existing admin, ENP, client, witness, and sub-org-admin messaging behavior unchanged.
- [ ] Add regression tests for allowed client messaging, unrelated client denial, inactive assignment denial, and unchanged ENP/client behavior.

## Verification

Run:

```bash
pnpm --filter @repo/backend test -- messages
pnpm --filter @repo/backend typecheck
```

## Commit And Rename

```bash
git add apps/backend/src/modules/v1/messages packages/contracts/src/modules/v1/messages
git commit -m "feat: allow scoped secretary client messaging"
git mv docs/tickets/secretary-role-enp-assignment/backend/sec-4-secretary-messaging-permissions.md docs/tickets/secretary-role-enp-assignment/backend/sec-4-secretary-messaging-permissions-DONE.md
git add docs/tickets/secretary-role-enp-assignment/backend/sec-4-secretary-messaging-permissions-DONE.md
git commit -m "docs: mark secretary messaging ticket done"
```

