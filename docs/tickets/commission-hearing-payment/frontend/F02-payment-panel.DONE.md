# F02 — frontend: lobby ₱50 QR payment panel

**Layer:** web
**Depends on:** F01

## Problem

The applicant needs a payment card in the lobby showing the ₱50 fee, a QRPH QR code, a checkout link,
and a "paid" confirmation — reusing the appointments panel look.

## Reference

`apps/web/features/appointments/components/meeting/meeting-payment-panel.tsx` — copy the
`qrImageUrl`/`MeetingQrImage` helper (quickchart.io QR), sandbox "Mark paid" button, paid state,
and "checks every few seconds" copy.

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-payment-panel.tsx`

## Implementation

1. Props: `{ hearingRoomId: string }`. Consume `useCommissionHearingPaymentStatusQuery` (F01).
2. If `!required` (ENA) → render nothing.
3. If `paid` → green "Payment complete" confirmation.
4. Otherwise: show ₱50 amount, a "Show / refresh QR" button calling `useCreateCommissionHearingPaymentMutation`,
   render the QR from `qrCode` (reuse the quickchart helper), a checkout link fallback, and a sandbox
   "Mark paid" button (`useSimulateCommissionHearingPaymentMutation`) gated on `sandboxTestMode`.
5. Use shadcn `Card`/`Button`; tailwind `size-*` for square icons.

## Acceptance criteria

- [ ] Applicant sees ₱50 panel with QR + checkout link; ENA sees nothing.
- [ ] Panel flips to "Payment complete" when status becomes `succeeded`.
- [ ] Sandbox "Mark paid" only shows in sandbox mode.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add lobby payment panel [F02]`
