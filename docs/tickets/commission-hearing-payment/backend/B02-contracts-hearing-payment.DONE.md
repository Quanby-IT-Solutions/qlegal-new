# B02 — contracts: hearing payment status / create / simulate

**Layer:** contracts
**Depends on:** B01

## Problem

The frontend lobby needs a typed contract to fetch payment status and create a ₱50 hearing payment,
mirroring the appointments meeting-payment contract.

## Reference

- Appointments payment contract/schema: `packages/contracts/src/modules/v1/appointments/` (the
  `MeetingPaymentStatus` shape and `getMeetingPayment` / `createMeetingPayment` / simulate routes).
- Commission hearing contract: `packages/contracts/src/modules/v1/commission-hearings/commission-hearings.contract.ts`
  + `commission-hearings.schema.ts`.
- Contract registration: `packages/contracts/src/modules/v1/v1.contract.ts`.

## Files

- **Edit:** `packages/contracts/src/modules/v1/commission-hearings/commission-hearings.schema.ts`
- **Edit:** `packages/contracts/src/modules/v1/commission-hearings/commission-hearings.contract.ts`
- **Edit:** the payments purpose Zod enum wherever it is enumerated (search for `meeting_session`
  in `packages/contracts/src/modules/v1/payments/`) — add `commission_hearing`.

## Implementation

1. Add `CommissionHearingPaymentStatusSchema` to the schema file:
   ```ts
   export const CommissionHearingPaymentStatusSchema = z.object({
     hearingRoomId: z.string(),
     amountPhp: z.number().int(),          // always 50
     required: z.boolean(),                // true for applicant, false for ENA
     paid: z.boolean(),
     status: z.enum(["none", "pending", "processing", "succeeded", "failed"]),
     paymentIntentId: z.string().nullable(),
     qrCode: z.string().nullable(),
     checkoutUrl: z.string().nullable(),
     sandboxTestMode: z.boolean(),
     paidAt: z.string().nullable(),
   })
   export type CommissionHearingPaymentStatus = z.infer<typeof CommissionHearingPaymentStatusSchema>
   ```
2. Add routes to the contract (reuse `CommissionHearingIdSchema` for input):
   - `getPaymentStatus`: `GET /commission-hearings/{id}/payment` → `CommissionHearingPaymentStatusSchema`
   - `createPayment`: `POST /commission-hearings/{id}/payment` → `CommissionHearingPaymentStatusSchema`
   - `simulatePayment`: `POST /commission-hearings/{id}/payment/simulate` → `CommissionHearingPaymentStatusSchema`
     (dev/sandbox parity with appointments' simulate).
3. Add `"commission_hearing"` to the payments purpose Zod enum so admin/payment list endpoints accept it.

## Acceptance criteria

- [ ] New schema + three routes exported and registered under the v1 contract.
- [ ] Payments purpose enum includes `commission_hearing`.
- [ ] Types compile end-to-end (contract → backend `V1Inputs/Outputs` → web client).
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add hearing payment contracts [B02]`
