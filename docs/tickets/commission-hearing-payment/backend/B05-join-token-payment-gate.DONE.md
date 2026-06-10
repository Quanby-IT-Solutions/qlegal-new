# B05 — gating: block applicant join-token until paid

**Layer:** backend
**Depends on:** B03

## Problem

The applicant must not enter the LiveKit meeting room until the ₱50 fee is paid. Enforce on the
server in `issueJoinToken`. ENA host (and later oppositors) bypass.

## Reference

`commission-hearings.service.ts:196-242` (`issueJoinToken`) — already validates `in_session`,
liveness, location audit before minting the token. Gate pattern: `appointments/lib/meeting-payment-gates.ts`.

## Files

- **Create:** `apps/backend/src/modules/v1/commission-hearings/lib/commission-hearing-payment-gate.ts`
- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.service.ts`

## Implementation

1. New `lib/commission-hearing-payment-gate.ts` exporting
   `assertHearingPaymentSettled(db, hearingRoomId)` — throws `ORPCError("FORBIDDEN", "Pay the ₱50 hearing fee before joining")`
   unless a succeeded `commission_hearing` intent exists for the room.
2. In `issueJoinToken`, after the existing lobby/liveness/location checks and after resolving
   `participantRole`: if `participantRole === "applicant"`, call the gate. ENA (`admin_host`) is never
   gated. (Oppositor role does not exist yet — opposition B05 will route it to bypass.)
3. Surface payment state in `shapeOne` so the lobby can show the QR pre-join: add
   `paymentRequired: boolean` + `paymentStatus: "none"|"pending"|"processing"|"succeeded"|"failed"`
   to the hearing DTO + `CommissionHearingSchema`.

## Acceptance criteria

- [ ] Applicant with no succeeded payment → `issueJoinToken` returns `FORBIDDEN`.
- [ ] After payment succeeds, applicant gets a token and joins.
- [ ] ENA host joins regardless of payment.
- [ ] Hearing DTO exposes `paymentRequired` / `paymentStatus`.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): gate join token on hearing payment [B05]`
