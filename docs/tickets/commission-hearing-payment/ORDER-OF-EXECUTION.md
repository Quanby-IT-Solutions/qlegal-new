# Commission Hearing Payment — Order of Execution

Goal: require the ENP applicant to pay a **flat ₱50 hearing session fee** before joining the
commission hearing meeting room. The ENA host is never charged. Reuse the existing appointments
meeting-payment flow (HitPay QRPH + `paymentIntents` + single webhook + admin override).

User decisions (locked):
- Flat **₱50 total**, no convenience/processing/VAT breakdown.
- **Applicant (ENP) pays**; ENA host bypasses.
- Provider: **reuse HitPay QRPH** (same gateway/webhook as appointments).
- Gate **before joining the meeting room** — block `issueJoinToken` for the applicant until paid.

## Reuse (no new gateway)

- `paymentIntents` table — `packages/db/src/schema.ts:541-580`.
- Create/status pattern — `appointments.service.ts:1824-1942` (`createMeetingPayment`), `1792-1822`
  (`getMeetingPaymentStatus`), HitPay sync `1724-1763`.
- HitPay service — `apps/backend/src/services/hitpay/`.
- Webhook — `apps/backend/src/modules/v1/payments/payment-hitpay-webhook.service.ts`.
- Admin override (purpose-agnostic) — `payments.service.ts:104-134`.
- Frontend panel/hook pattern — `apps/web/features/appointments/components/meeting/meeting-payment-panel.tsx`,
  `apps/web/features/appointments/api/meeting.hooks.ts`.

## Tickets

### Backend
- [x] **B01** — `backend/B01-payment-intents-hearing-purpose.DONE.md` — add `commission_hearing` purpose + `hearingRoomId` FK to `paymentIntents`
- [x] **B02** — `backend/B02-contracts-hearing-payment.DONE.md` — payment status/create/simulate contracts
- [x] **B03** — `backend/B03-service-hearing-payment.DONE.md` — `createHearingPayment` / `getHearingPaymentStatus` (flat ₱50)
- [x] **B04** — `backend/B04-webhook-hearing-purpose.DONE.md` — webhook resolves `commission_hearing` intents
- [x] **B05** — `backend/B05-join-token-payment-gate.DONE.md` — block applicant join-token until paid

### Frontend
- [x] **F01** — `frontend/F01-payment-hooks.DONE.md` — payment status/create/simulate hooks
- [x] **F02** — `frontend/F02-payment-panel.DONE.md` — lobby ₱50 QR payment panel
- [x] **F03** — `frontend/F03-lobby-payment-gate.DONE.md` — gate Join button in lobby
- [x] **F04** — `frontend/F04-payment-ws-event.DONE.md` — `commission-hearing:payment-updated` ws event

## Execute in order

Backend: B01 → B02 → B03 → B04 → B05. (B04 only needs B01; can interleave.)
Frontend: F01 → F02 → F03 → F04. Each frontend ticket needs its backend contract first (B02/B03/B04).

> Cross-feature: **B05 here edits `issueJoinToken`** — land it BEFORE the opposition feature's
> join-token wiring ticket to avoid a merge conflict in the same method.

## Execution Rule

After EACH ticket:
1. `pnpm lint && pnpm typecheck`.
2. ONE conventional commit, only that ticket's files, subject `feat(commission-hearing): ... [B01]`.
3. Rename `Bxx-name.md` → `Bxx-name.DONE.md` and tick the box.

One ticket = one commit. Commit trailer:
`Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
