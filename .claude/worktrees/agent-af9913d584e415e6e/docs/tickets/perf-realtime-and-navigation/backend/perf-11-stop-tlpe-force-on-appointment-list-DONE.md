# PERF-11 Backend: Do Not Force TLPE Sync On Appointment List

**Agent lane:** C (`agent-lanes.md`) — after PERF-10, then PERF-7.

## Goal

`appointment.list` runs on a timer (and used to run on every WS invalidate-all). It calls `syncPendingOnlineBookingQuotePaymentsForClient`, which loops unpaid quotes and `trySyncMeetingPaymentFromRemote(..., { force: true })`. That hits TLPE on every list GET and blocks “Join meeting” / navigation behind a payment provider.

## Files

- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts` (`list`, `syncPendingOnlineBookingQuotePaymentsForClient`, `trySyncMeetingPaymentFromRemote`)
- Modify: `apps/backend/src/services/tlpe/tlpe-intent-sync.ts` / `tlpe-sync-throttle.ts` if list must share the throttle
- Modify: existing appointments/payment specs

## Steps

- [ ] Remove `force: true` from the list-path sync. List may **read** local `payment_intents` and heal rows that are **already** `succeeded` in DB (the `findSucceededMeetingPaymentIntent` branch can stay).
- [ ] Do not call TLPE `/sync` from `list` at all unless you have a dedicated, throttled background path. Webhooks + explicit status/return endpoints (`getBookingQuotePaymentStatus` with `syncFromRemote`) remain the remote sync.
- [ ] Keep `shapeMany` but do not add more sequential provider calls. Parallelize independent maps if easy (counts/fees already two queries — can `Promise.all` with names).
- [ ] Tests: `list` does not call TLPE client; unpaid `quote_sent` still returns items from DB.

## Verification

```bash
pnpm --filter @repo/backend test -- appointments
pnpm --filter @repo/backend typecheck
```

## Out of scope

- Frontend poll (PERF-9). Payment return burst sync on the status endpoint stays.

## Commit And Rename

```bash
git add apps/backend/src/modules/v1/appointments apps/backend/src/services/tlpe
git commit -m "$(cat <<'EOF'
fix: stop forcing tlpe sync on appointment list

EOF
)"
```
