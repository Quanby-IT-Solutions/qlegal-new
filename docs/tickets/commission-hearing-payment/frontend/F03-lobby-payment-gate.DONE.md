# F03 — frontend: gate the lobby Join button on payment

**Layer:** web
**Depends on:** F02

## Problem

The lobby must block "Join hearing" for the applicant until the ₱50 fee is paid, and mount the
payment panel. ENA (and later oppositor) bypass.

## Reference

`apps/web/features/commission-hearing/components/commission-hearing-lobby-content.tsx` — `joinHearing()`
flow (~85-110), the `joinBlockedReason` / disabled-button logic, `isApplicantParticipant` role check.

## Files

- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-lobby-content.tsx`

## Implementation

1. When the participant is the applicant, mount `<CommissionHearingPaymentPanel hearingRoomId={id} />`
   above the Join controls.
2. Add an unpaid-payment reason to the existing join-block chain (alongside liveness/location): when
   `paymentStatus !== "succeeded"` for the applicant, disable Join with copy "Pay the ₱50 hearing fee to continue".
   Read status from the hearing DTO (`paymentRequired`/`paymentStatus` from B05) or the payment query.
3. ENA path unchanged (bypass). Keep oppositor bypass in mind (opposition F04 finalizes role-awareness).

## Acceptance criteria

- [ ] Applicant cannot click Join until payment succeeded; panel visible.
- [ ] ENA joins without payment.
- [ ] Once paid, Join enables (server gate from B05 also passes).
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): gate lobby join on payment [F03]`
