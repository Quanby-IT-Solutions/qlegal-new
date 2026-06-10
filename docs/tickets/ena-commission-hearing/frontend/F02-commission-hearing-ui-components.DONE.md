# F02 — Frontend: commission hearing UI components

**Layer:** frontend
**Depends on:** F01, B07

## Goal

Build the dedicated hearing UI — ENA-controlled, no payment/document/signing — with its own layout.

## Files to create / modify

All under **`apps/web/features/commission-hearing/components/`**:

- `commission-hearing-meeting-content.tsx` — orchestrator/layout. LiveKit room (reuse the
  `meeting-video-stage.tsx` pattern from appointments for the video grid). **No** payment panel, **no**
  documents panel, **no** ENB/signing. Reads token metadata role to decide ENA vs applicant UI.
- `commission-hearing-control-bar.tsx` — **ENA-only** (role `ena_host`): **Invite applicant**,
  **End session** (calls `useEndHearingMutation`, no document gate), **Leave meeting**. Applicant
  (role `hearing_applicant`) sees only **Leave meeting**.
- `commission-hearing-lobby-content.tsx` — minimal lobby: display-name + Join button →
  `lobbyCheck` then `issueJoinToken`. **No** KYC / liveness / location steps. Handles the `?invite=`
  token for applicants.
- `commission-hearing-recording-notice.tsx` — recording **notice** overlay shown to all participants
  once `status === "in_session"`. Server egress is authoritative — **no** client recorder, **no**
  toggle. (Reuse copy/markup from `meeting-recording-notice-overlay.tsx`.)
- `commission-hearing-chat-panel.tsx` — keyed by `hearingRoomId`; WS event
  `commission-hearing:chat` (reuse `session-chat-panel.tsx` pattern).
- `commission-hearing-invite-dialog.tsx` — single applicant target (reuse `invite-guest-dialog.tsx`
  pattern, but one recipient, no role picker).

## Implementation notes

- Subscribe to WS `commission-hearing:opened` / `:ended` / `:chat` via the existing
  `services/ws/ws-client.ts` join/emit helpers, keyed by hearing room id.
- Co-locate component prop types in each file (no separate `.types.ts`). kebab-case filenames.
- Use `size-*` Tailwind utilities for square icons.

## Acceptance criteria

- ENA UI shows exactly: Invite, End session, Leave. Applicant shows only: Leave.
- Recording notice visible to all once in session; no toggle, no client recorder.
- No payment/document/signing UI anywhere in the feature.
- `pnpm --filter web typecheck` + `lint` pass.

## Commit

`feat(commission-hearing): add hearing meeting and lobby ui [F02]`
