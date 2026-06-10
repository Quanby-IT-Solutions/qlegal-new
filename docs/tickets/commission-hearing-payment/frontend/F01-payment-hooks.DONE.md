# F01 — frontend: hearing payment hooks

**Layer:** web (apps/web)
**Depends on:** B02 (contract), B03 (endpoints)

## Problem

The lobby needs TanStack Query hooks to fetch/poll hearing payment status and to create/simulate a
payment, mirroring the appointments meeting-payment hooks.

## Reference

`apps/web/features/appointments/api/meeting.hooks.ts` — `useMeetingPaymentStatusQuery` (4s
`refetchInterval` while `required && !paid`, else `false`), `useCreateMeetingPaymentMutation`,
`useSimulateMeetingPaymentMutation`. Existing hooks file: `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`.

## Files

- **Edit:** `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`

## Implementation

Add (following the file's `orpc as any` + `invalidateCommissionHearing` conventions):

- `useCommissionHearingPaymentStatusQuery(hearingRoomId)` → `orpc.commissionHearing.getPaymentStatus`.
  `refetchInterval: (q) => (q.state.data?.required && !q.state.data?.paid ? 4_000 : false)`.
- `useCreateCommissionHearingPaymentMutation(hearingRoomId)` → `orpcClient.commissionHearing.createPayment`;
  invalidate the payment-status query key on success.
- `useSimulateCommissionHearingPaymentMutation(hearingRoomId)` → `orpcClient.commissionHearing.simulatePayment`
  (sandbox); invalidate on success.

## Acceptance criteria

- [ ] Three hooks exported with correct oRPC paths.
- [ ] Status query stops polling once `paid` (returns `false`).
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add hearing payment hooks [F01]`
