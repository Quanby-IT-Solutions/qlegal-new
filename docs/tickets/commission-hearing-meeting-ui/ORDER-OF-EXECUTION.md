# Commission Hearing Meeting UI — Order of Execution

Goal: bring the commission hearing meeting room (`/commission-hearings/[id]/meeting`) to
parity with the appointments room for three things the user called out:

1. Recording notice → modal overlay matching appointments (RA 10173 + Join anyway / Leave).
2. Participant layout → right sidebar with **Tabs** (Participants | Chat), like appointments.
3. Real-time chat → already socket.io-driven; preserve it inside the new tab and verify live delivery.

## Scope note: backend NOT required

All backend pieces already exist and are reused as-is:

- **Chat real-time:** backend emits `commission-hearing:chat` over the `/events` socket.io
  namespace (`EventsService.emitToSession`); frontend already subscribes and refetches.
- **Recording:** server-side LiveKit egress auto-starts on `openSession` / stops on `endSession`;
  `commission-hearing:recording` event already broadcast; `recordingActive` already on the hearing DTO.
- **Participants:** rendered client-side from LiveKit (`useParticipants`), no API needed.

See `backend/README.md`. No contract, schema, DB, controller, or service changes in this feature.

## Tickets

### Frontend

- [x] **F01** — `frontend/F01-recording-notice-overlay.DONE.md` — Recording notice modal overlay (parity w/ appointments)
- [x] **F02** — `frontend/F02-tabbed-sidebar-participants.DONE.md` — Tabbed sidebar (Participants | Chat) + participants panel
- [x] **F03** — `frontend/F03-realtime-chat-in-tab.DONE.md` — Preserve & verify real-time socket.io chat inside Chat tab

Execute in order: F01 → F02 → F03. F03 depends on F02 (chat lives inside the tab built in F02).

## Execution Rule

After finishing EACH ticket:

1. Run `pnpm lint && pnpm typecheck` (scope to `apps/web` is fine).
2. Make ONE conventional commit staging only that ticket's changed files, subject scoped like
   `feat(commission-hearing): ... [F01]`.
3. Rename the ticket `Fxx-name.md` → `Fxx-name.DONE.md` and tick its box above.

One ticket = one commit. Never batch. Commit trailer:
`Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
