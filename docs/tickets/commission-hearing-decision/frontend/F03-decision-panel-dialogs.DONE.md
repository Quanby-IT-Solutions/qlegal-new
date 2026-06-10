# F03 — frontend: ENA grant/deny panel + dialogs

**Layer:** web
**Depends on:** F02

## Problem

The ENA needs Grant / Deny controls on the notice page, with a confirm dialog capturing the
commission details (grant) or a reason (deny).

## Reference

shadcn `Dialog`/`Form` usage in `commission-hearing-invite-dialog.tsx` and the schedule form
`commission-summary-hearing-schedule-form.tsx`.

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-decision-panel.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-grant-dialog.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-deny-dialog.tsx`

## Implementation

1. `commission-hearing-decision-panel.tsx` — ENA-only; renders Grant + Deny buttons. Hidden when the
   application is already decided (show certificate / denied state instead).
2. Grant dialog: fields `commissionedName` (prefill applicant name), `placeOfWork` (prefill from
   profile/notary address), `commissionDate` (default today), read-only computed `termEndDate`
   (Dec 31 of next year), and a static `A.M. No. 24-10-14-SC` reference line. Submit →
   `useGrantCommissionMutation`.
3. Deny dialog: `reason` textarea. Submit → `useDenyCommissionMutation`.
4. On success, invalidate queries (handled in hooks) so the notice page re-renders the new state.

## Acceptance criteria

- [ ] ENA can grant (with name/place/date) and deny (with reason) from the notice page.
- [ ] Term end shown as Dec 31 of (commission year + 1).
- [ ] Panel hides once decided.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add grant/deny panel + dialogs [F03]`
