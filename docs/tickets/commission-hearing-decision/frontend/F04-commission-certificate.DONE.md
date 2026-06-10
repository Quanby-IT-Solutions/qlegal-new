# F04 — frontend: issued commission certificate component

**Layer:** web
**Depends on:** F03

## Problem

When granted, show the electronic notarial commission "substantially in" the SC form.

## Reference

Print/disclosure pattern: `apps/web/features/appointments/components/appointment-payment-receipt-disclosure.tsx`.
Certificate text (from the rules):

> REPUBLIC OF THE PHILIPPINES — SUPREME COURT — ELECTRONIC NOTARY ADMINISTRATOR
> This is to certify that **[name]** of **[place of work]** is on **[commission date]** commissioned
> by the undersigned as an Electronic Notary Public authorized to execute electronic notarial acts in
> accordance with A.M. No. 24-10-14-SC or the "Rules on Electronic Notarization" for a term ending on
> **[term end date]**.

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-commission-certificate.tsx`

## Implementation

1. Props: the `EnpCommission` record (name, place of work, commissionDate, termEndDate, amNumber).
2. Render the SC certificate layout with formatted dates (`en-PH`). Add a print/export affordance
   reusing the disclosure pattern.
3. Used by the notice page (F02) and admin detail (F07) when the application is approved.

## Acceptance criteria

- [ ] Certificate renders name, place of work, commission date, term end, and A.M. No. 24-10-14-SC.
- [ ] Dates formatted for PH locale; printable.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add commission certificate [F04]`
