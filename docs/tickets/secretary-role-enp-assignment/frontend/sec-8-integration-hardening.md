# SEC-8 Frontend/Backend: Integration Hardening

## Goal

Finish the feature by checking cross-layer role consistency, route visibility, authorization denial paths, and verification commands.

## Files

- Modify only files needed to fix drift found by verification.
- Update this ticket with blocked manual verification notes if external services or seed data prevent full manual testing.

## Steps

- [ ] Search for app role unions and add `secretary` where required: `rg -n "\"sub_org_admin\"|SiteRole|QlegalRole|UserRole" apps packages`.
- [ ] Confirm `secretary` cannot satisfy admin, ENP, client, witness, or sub-org-admin role guards.
- [ ] Confirm admin secretary nav visibility matches backend `@Roles` policy.
- [ ] Confirm every secretary backend query scopes by active assignment before applying client filters.
- [ ] Confirm generic admin role reassignment cannot create secretary users unless product explicitly asked for it.
- [ ] Confirm temporary passwords are never audited, logged, stored in docs, or returned by list endpoints.
- [ ] Confirm secretary UI uses theme tokens and no copied hard-coded palette.
- [ ] Run the full verification commands below and fix any drift.

## Verification

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/db typecheck
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/backend test -- admin secretary messages effective-app-role
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Manual checks:

- Admin creates a secretary and sees the temporary password once.
- Secretary can sign in and lands on `/secretary`.
- Admin assigns ENP A and not ENP B.
- Secretary sees ENP A data only.
- Secretary cannot mutate notarization operations.
- Secretary can message only connected clients for assigned ENPs.
- Deactivating the assignment removes data and messaging access.

## Commit And Rename

```bash
git add apps packages docs/tickets/secretary-role-enp-assignment
git commit -m "chore: harden secretary role integration"
git mv docs/tickets/secretary-role-enp-assignment/frontend/sec-8-integration-hardening.md docs/tickets/secretary-role-enp-assignment/frontend/sec-8-integration-hardening-DONE.md
git add docs/tickets/secretary-role-enp-assignment/frontend/sec-8-integration-hardening-DONE.md
git commit -m "docs: mark secretary integration ticket done"
```

