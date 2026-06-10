# F04 — frontend: `commission-hearing:payment-updated` ws event

**Layer:** web
**Depends on:** F02, B04 (event emission)

## Problem

When the HitPay webhook settles the payment, the lobby should react instantly instead of waiting on
the 4s poll. Wire the realtime event.

## Reference

`apps/web/services/ws/ws-client.ts` — `QlegalServerToClientEvents` interface (~30-60) AND the
`forward(...)` block (~172-175). `appointments:payment-updated` is the existing analogue.

## Files

- **Edit:** `apps/web/services/ws/ws-client.ts`
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-payment-panel.tsx`

## Implementation

1. Add `"commission-hearing:payment-updated": (payload: { hearingRoomId: string; status: string; paidAt: string | null }) => void`
   to the server→client interface AND a matching line in the `forward(...)` block (missing the forward
   call silently drops the event).
2. In the payment panel, subscribe to the event for the current `hearingRoomId` and invalidate/refetch
   the payment status query on receipt.

## Acceptance criteria

- [ ] Completing payment in the bank app flips the panel to "Payment complete" within ~1s (no manual refresh).
- [ ] Event registered in both the interface and the forward block.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): realtime payment-updated event [F04]`
