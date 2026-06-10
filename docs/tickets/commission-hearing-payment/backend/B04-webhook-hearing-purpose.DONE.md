# B04 — webhook: resolve `commission_hearing` intents

**Layer:** backend
**Depends on:** B01

## Problem

The HitPay webhook currently early-returns for non-`meeting_session` intents, so a hearing payment
would never settle to `succeeded`. The single webhook must handle both intent kinds.

## Reference

`apps/backend/src/modules/v1/payments/payment-hitpay-webhook.service.ts` — intent lookup by
reference_number / externalId (~42-65), purpose check (~70-73), succeeded update (~77-85),
appointment emit (~87-101).

## Files

- **Edit:** `apps/backend/src/modules/v1/payments/payment-hitpay-webhook.service.ts`

## Implementation

1. At the purpose check (~70-73): do **not** early-return for non-`meeting_session`. Branch:
   - `meeting_session` → keep existing appointment emit (`appointments:payment-updated`).
   - `commission_hearing` → after the shared succeeded update, look up the room via
     `commissionHearingRooms` by `intent.hearingRoomId`, then emit `commission-hearing:payment-updated`
     to the room's `applicantUserId` and `enaUserId` (via `EventsService`). Include `{ hearingRoomId, status: "succeeded", paidAt }`.
   - other purposes → no emit (existing behavior).
2. The succeeded update (set status, paidAt) is shared — keep it before the branch.
3. Register the event in the events gateway/types if a server→client event list is enforced.

## Acceptance criteria

- [ ] Completing a HitPay payment for a `commission_hearing` intent sets it `succeeded` + `paidAt`.
- [ ] `commission-hearing:payment-updated` emitted to applicant + ENA; appointment path unchanged.
- [ ] Non-completed webhook statuses still ignored.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): settle hearing payments via webhook [B04]`
