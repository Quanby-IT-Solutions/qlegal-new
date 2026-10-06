# CON-2: what a consultation's price looks like before the quote

**Status:** decided · **Written:** 2026-10-06 · **Owner:** Miguel Isorena (mobile), product rule from Sean Palacay · **Ticket:** CON-2 (Linear PAL-53)
**Refs:** FR-REQ-05, QA-PAY-1, `ConsultationDuration`, `request_review_step.dart`, `consultation_length_picker.dart`

## Decision

**The client pays the lawyer's fee, plus payment processing and VAT. Qredits are the ENP's,
not the client's.** This is the product rule (Sean, relayed 2026-10-06), and it decides the
display:

- The review step shows the **lawyer's fee** for the chosen length, under the label
  **"Lawyer's fee"**, never under a word that reads as the amount charged.
- The same card says what is added: **"Payment processing and VAT are added at checkout.
  You pay only after the lawyer accepts."**
- The length picker's rows keep the lawyer's fee for each length, and its subtitle names it:
  **"The lawyer's fee is ₱50 per 30 minutes. You can book up to 3 hours."**
- No Qredit or "platform fee" estimate is shown, because the client does not pay one.

Of the ticket's three candidates this is (a), the lawyer's fee relabelled. The ticket
recommended (b), lawyer's fee plus a platform-Qredit estimate. (b) rested on the server
billing Qredits to the client, which the product rule says it must not do (below).

## Deviation from the ticket

- The ticket's `ConsultationDuration.platformQreditsFor` / `platformFeePhpFor` pair and test
  `CON2-T01` were **not built**: under the rule they would compute a charge the client is not
  meant to pay.
- Tests are `CON2-T02`..`T04` in `test/features/request/con2_consultation_price_display_test.dart`,
  asserting the English copy itself (label, figure and note in one card; picker subtitle).
- The catalogue key `reqConsultationTotal` was renamed `reqConsultationLawyerFee`, because a
  key called "Total" invites the next writer to put a total in it.

## The server does not follow the rule today

`computeMeetingPaymentBreakdown` (`apps/backend/src/modules/v1/appointments/lib/meeting-payment-breakdown.ts:70-95`)
builds the client's charge as lawyer's fee **+ Qredits × ₱50** + processing + VAT, and
`resolveMeetingPaymentFees` (`appointments.service.ts`) calls it with the appointment's Qredit
count for every online booking, notarisation and consultation alike. It came in with
`ba8b787d6` (2026-09-15, "update payment breakdown to include Qredits") and is the same on
`origin/staging`.

So until the backend changes, the checkout total for a 30-minute consultation is still
₱50 lawyer + ₱50 Qredit + processing + VAT, which is ₱50 per 30 minutes more than the review
step leads the client to expect. The review step follows the product rule rather than the
current server, because the server is the side that is wrong. The fee card at checkout
(CON-5) draws the Qredit row whenever the server sends one, so the extra charge is at least
itemised where the client pays. The backend fix is CON-BE-1 (Linear PAL-73; see
`con-3-consultation-recording.md` for the related recording charge).
