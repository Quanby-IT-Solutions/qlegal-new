# F03 — Preserve & verify real-time socket.io chat inside Chat tab

## Context

User asked for the real-time websocket (socket.io) chat — "I was using websocket.io for that, it
should be in our hearing session too." Good news: it already exists. This ticket verifies it still
works after the F02 tab refactor and locks the live-delivery behaviour. **No backend changes.**

## How it already works (do not rebuild)

- **Backend:** `commission-hearings.service.ts → sendChat()` inserts the message and broadcasts via
  `events.emitToSession(id, "commission-hearing:chat", msg)` on the `/events` socket.io namespace.
- **Frontend transport:** `apps/web/services/ws/ws-client.ts` — `joinSessionRoom`,
  `subscribeQlegalEvent`.
- **Meeting content:** `commission-hearing-meeting-content.tsx` already:
  - joins the room: `joinSessionRoom(hearingRoomId)` (effect ~line 57),
  - subscribes: `subscribeQlegalEvent("commission-hearing:chat", …) → chatQ.refetch()` (effect ~line 81).
- **Send path:** `useSendHearingChatMutation` (oRPC `sendChat`) in
  `commission-hearing/api/commission-hearing.hooks.ts`; UI in `commission-hearing-chat-panel.tsx`.

So: send = HTTP/oRPC mutation; receive = socket.io event → TanStack refetch. Same pattern as
appointments (`SessionChatPanel`).

## Work

1. Confirm the `commission-hearing:chat` subscription effect is **unaffected** by F02 — because the
   Chat `TabsContent` uses `keepMounted`, the panel stays mounted, but note the subscription lives in
   `commission-hearing-meeting-content.tsx` (always mounted) not the panel, so it is robust either way.
   Verify the effect deps still include `chatQ` and `hearingRoomId`.
2. Sanity-check the room id matching guard: `if (message.hearingRoomId !== hearingRoomId) return`.
3. Optional polish (do only if trivial): on receiving a `commission-hearing:chat` event while the
   user is on the Participants tab, surface a subtle unread indicator on the Chat trigger. Skip if it
   balloons scope.

## Manual verification (two browsers / two roles)

- [ ] Admin opens hearing; applicant joins via lobby/invite.
- [ ] Admin sends a chat message → appears on applicant side within ~1s **without** a manual
      refresh (socket-driven refetch).
- [ ] Reverse direction works (applicant → admin).
- [ ] Message persists on reload (`listChat` query).
- [ ] Sender sees own message as "You".
- [ ] Switching to Participants tab and back does not drop incoming messages.

## Acceptance criteria

- [ ] Real-time chat delivers both directions over socket.io with no manual refresh.
- [ ] No regression after F02; chat tab functions identically to pre-refactor.
- [ ] No backend/contract changes in this ticket.
- [ ] `pnpm lint && pnpm typecheck` clean.
