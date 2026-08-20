# PERF-8 Frontend: Reliable Session WebSocket

**Agent lane:** C (`agent-lanes.md`) — after PERF-7, then PERF-9.

## Goal

Live events should ride a WebSocket, not Engine.IO long-polling, and the public meeting page must keep a socket lease. Today the client starts with polling, trailing-slash flags disagree with the server, and `/appointments/[id]/meeting` is a public route **without** `SiteRealtimeClient`. Join failures only toast in development, so production looks “slow.”

## Files

- Modify: `apps/web/services/ws/ws-client.ts`
- Modify: `apps/web/services/ws/ws-client.test.ts`
- Modify: `apps/web/features/realtime/components/site-realtime-client.tsx`
- Modify: `apps/web/features/appointments/components/appointment-meeting-route-entry.tsx` or `appointment-meeting-content.tsx`
- Modify: `apps/web/app/(public)/appointments/[id]/meeting/page.tsx` only if the lease should mount at page level
- Optional comment: `apps/web/env.ts` for `NEXT_PUBLIC_WS_ORIGIN` (same-origin vs baked build arg)

## Steps

- [ ] Set Socket.IO `transports: ["websocket", "polling"]` (websocket first). Keep polling as fallback.
- [ ] Align `addTrailingSlash` with the Nest gateway (`false` on both, **or** true on both). Update `ws-client.test.ts`.
- [ ] Mount `acquireQlegalSocketConnection` on the public meeting route (guest + ENP/client). Do not wait for `sessionRoomId` to create the socket; `joinSessionRoom` still runs when the room id exists.
- [ ] On `join-session` timeout/forbidden, surface a non-dev toast or inline banner (“Live updates delayed”) so production is not silent.
- [ ] After reconnect, keep existing re-join of session rooms.
- [ ] Document in ticket notes (not a new README unless needed): production should leave `NEXT_PUBLIC_WS_ORIGIN` empty so nginx `/socket.io` is used; a wrong build-arg origin causes reconnect loops.

## Verification

```bash
pnpm --filter @repo/web test -- ws-client
pnpm --filter @repo/web typecheck
```

Manual: DevTools → Network → WS. One `websocket` to `/socket.io`. Meeting as guest still receives `session:chat` / signing events.

## Out of scope

- Redis adapter (PERF-13, optional).
- Nginx `/api` hop (PERF-12).

## Commit And Rename

```bash
git add apps/web/services/ws apps/web/features/realtime apps/web/features/appointments apps/web/app
git commit -m "$(cat <<'EOF'
fix: make session websocket connect reliably

EOF
)"
```
