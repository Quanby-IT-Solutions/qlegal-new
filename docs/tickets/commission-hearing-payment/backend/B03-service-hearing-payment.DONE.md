# B03 — service+controller: createHearingPayment / getHearingPaymentStatus (flat ₱50)

**Layer:** backend service + controller
**Depends on:** B02

## Problem

Implement the hearing payment endpoints. Flat ₱50, applicant-only, HitPay QRPH. No fee breakdown.

## Reference

- `appointments.service.ts:1824-1942` (`createMeetingPayment`), `1792-1822` (`getMeetingPaymentStatus`),
  `1724-1763` (HitPay sync). HitPay service: `apps/backend/src/services/hitpay/`.
- Module to edit: `apps/backend/src/modules/v1/commission-hearings/commission-hearings.module.ts`
  (currently imports LiveKit + Events).

## Files

- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.service.ts`
- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.controller.ts`
- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.module.ts`

## Implementation

1. Import `HitpayModule` in the commission-hearings module; inject `HitpayService` into the service
   constructor (alongside `LiveKitTokenService`, `LiveKitEgressService`, `EventsService`).
2. Add a `HEARING_FEE_PHP = 50` constant.
3. `getHearingPaymentStatus(ctx, { id })`:
   - Load visible room via existing `getVisibleRoom`.
   - `required = ctx.userId === row.applicantUserId` (ENA → `required: false`, `paid: true`, `status: "none"`).
   - Find succeeded intent (`purpose="commission_hearing"`, `hearingRoomId=id`); else find active
     (pending/processing) and sync from HitPay via `hitpay.getPaymentRequest(externalId)` — mirror
     `getMeetingPaymentStatus` / `trySyncMeetingPaymentFromHitpay`.
   - Return `CommissionHearingPaymentStatus` (amountPhp 50, qrCode/checkoutUrl from metadata).
4. `createHearingPayment(ctx, { id })`:
   - Load room; assert `ctx.userId === row.applicantUserId` else `ORPCError("FORBIDDEN")`.
   - Cancel stale pending/processing intents for the room.
   - Insert `paymentIntents` (`amount: 50`, `currency: "PHP"`, `purpose: "commission_hearing"`,
     `hearingRoomId: id`, `userId: ctx.userId`, `provider`: hitpay-or-stub, `status: "pending"`,
     `description: "Commission hearing fee"`).
   - If HitPay configured: call `hitpay.createQrphPaymentRequest({ amountPhp: 50, referenceNumber: intent.id, ... })`,
     store `externalId` + `metadata {qrCode, checkoutUrl, hitpayStatus}`, set status `processing`.
   - Return the same status shape.
5. `simulateHearingPayment(ctx, { id })` (dev/sandbox): mark the active intent succeeded + `paidAt`,
   emit `commission-hearing:payment-updated` (event wired in B04). Guard to non-prod like appointments.
6. Add the three controller methods mapping to the B02 routes.
7. Private helpers `findSucceededHearingIntent(roomId)` / `findActiveHearingIntent(roomId)` (copy shape).

## Acceptance criteria

- [ ] Applicant can create a ₱50 hearing payment and fetch its status; ENA gets `required:false / paid:true`.
- [ ] HitPay request created with amount 50.00 and reference = intent id; metadata stores qr/checkout.
- [ ] Non-applicant create attempt → `FORBIDDEN`.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): implement hearing payment service [B03]`
