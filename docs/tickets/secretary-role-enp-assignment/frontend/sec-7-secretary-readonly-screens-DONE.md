# SEC-7 Frontend: Secretary Read-Only Screens

## Goal

Build the secretary console pages that consume the read-only API and intentionally omit ENP mutation controls.

## Files

- Create: `apps/web/features/secretary/api/secretary.hooks.ts`
- Create: `apps/web/app/(secretary)/secretary/page.tsx`
- Create: `apps/web/app/(secretary)/secretary/requests/page.tsx`
- Create: `apps/web/app/(secretary)/secretary/enb-access/page.tsx`
- Create: `apps/web/app/(secretary)/secretary/registry/page.tsx`
- Create: `apps/web/app/(secretary)/secretary/reports/page.tsx`
- Create: `apps/web/app/(secretary)/secretary/messages/page.tsx`
- Create: `apps/web/features/secretary/components/secretary-console-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-enb-access-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-registry-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-reports-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-message-client-button.tsx`
- Modify existing messages components only where needed to support a secretary route context.

## Steps

- [ ] Add client-only secretary hooks using `orpc.secretary.*` with sensible stale times and cache keys.
- [ ] Add thin page wrappers under `(secretary)/secretary/**`.
- [ ] Build overview with assigned ENP filter and metrics for appointments, document reviews, QuickSign, ENB access, and registry acts.
- [ ] Build Requests with tabs for appointments, document reviews, and QuickSign plus ENP/status filters.
- [ ] Build ENB Access table with requester, ENP, request type, certified true copy, outcome/status, and requested date.
- [ ] Build Registry table with act number, entry/book/page identifier when available, ENP, act type, title, SC status, and executed date.
- [ ] Build Reports with summary cards and simple chart/table views using existing UI patterns.
- [ ] Wire Messages to the existing messages UI with secretary route context and backend-filtered peer search.
- [ ] Ensure no approve, reject, quote, schedule, session, sign, seal, notarize, grant, refuse, edit, or sensitive export controls render in secretary screens.

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
```

Manual checks:

- Secretary with no assignments sees empty states.
- Secretary with one assignment sees only that ENP's data.
- ENP mutation controls are absent.
- Message-client buttons open the secretary messages route.

## Commit And Rename

```bash
git add apps/web/features/secretary 'apps/web/app/(secretary)/secretary' apps/web/features/messages
git commit -m "feat: add secretary read-only console"
git mv docs/tickets/secretary-role-enp-assignment/frontend/sec-7-secretary-readonly-screens.md docs/tickets/secretary-role-enp-assignment/frontend/sec-7-secretary-readonly-screens-DONE.md
git add docs/tickets/secretary-role-enp-assignment/frontend/sec-7-secretary-readonly-screens-DONE.md
git commit -m "docs: mark secretary screens ticket done"
```

