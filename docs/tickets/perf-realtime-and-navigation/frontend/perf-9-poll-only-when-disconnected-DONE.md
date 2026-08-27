# PERF-9 Frontend: Poll Only When The Socket Is Down

**Agent lane:** C (`agent-lanes.md`) — last in the live lane (after PERF-7 and PERF-8).

## Goal

Stop using 5–12s `refetchInterval` as the source of truth while Socket.IO is connected. Polling plus PERF-7’s old invalidate-all is what makes deployed “realtime” feel like a laggy refresh.

## Files

- Modify: `apps/web/features/appointments/api/appointments.hooks.ts` (`useAppointmentsQuery` 12s / 5s)
- Modify: `apps/web/features/appointments/api/meeting.hooks.ts` (signer/ENB/payment intervals)
- Modify: `apps/web/features/appointments/api/session-presence.hooks.ts` (4s, `staleTime: 0`)
- Modify: `apps/web/features/appointments/components/meeting/session-documents-panel.tsx` (`refetchIntervalMs: 5_000`)
- Modify: `apps/web/services/ws/ws-client.ts` to export a small `useQlegalSocketConnected()` / subscribe-able connected flag (keep it in this ticket if PERF-8 did not add it)
- Other hooks with `refetchInterval` used as live-sync (grep `refetchInterval` under `apps/web/features`)

## Steps

- [ ] Add a connection signal from the Socket.IO client (`connect` / `disconnect` / `reconnect`).
- [ ] Appointments list: `refetchInterval` **false** when socket connected; when disconnected, keep ~12s (5s if `quote_sent` unpaid).
- [ ] Meeting document signers: do not poll every 5s if `session:meeting-signing-updated` is applied (PERF-7). Poll only when disconnected or `pollWhileSigning` and socket down.
- [ ] Presence gate: keep a slower poll (e.g. 4s) **only** while `gateOpen === false`; stop once open. Do not use `staleTime: 0` forever.
- [ ] Payment/TLPE polls can stay while a checkout is actually pending; they are not WS-backed. Do not expand them.
- [ ] `refetchOnWindowFocus` can stay; it is not a 12s drumbeat.

## Verification

```bash
pnpm --filter @repo/web typecheck
```

Manual: open appointments with WS connected. Network should **not** hit `appointment.list` every 12s. Disconnect WS (block `/socket.io`) → polling resumes.

## Dependencies

PERF-7 (otherwise turning off polls makes the UI stale). PERF-8 recommended first.

## Commit And Rename

```bash
git add apps/web/features/appointments apps/web/services/ws
git commit -m "$(cat <<'EOF'
fix: poll lists only when websocket is down

EOF
)"
```
