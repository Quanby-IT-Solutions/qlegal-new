# B07 — Backend: LiveKit roles + Egress service

**Layer:** backend
**Depends on:** none (parallel; merge before B08 mints tokens / starts egress)

## Goal

Add hearing-specific LiveKit participant roles and a server-side recording (Egress) service so the
hearing is recorded durably without depending on the ENA's browser.

## Files to create / modify

- **Modify** `apps/backend/src/services/livekit/livekit-token.service.ts`
  - Extend `LiveKitParticipantRole` with `"ena_host"` and `"hearing_applicant"`.
  - Grant both identical publish/subscribe grants (camera, mic, screen). Set participant
    `metadata = { role }` so the web UI can render the ENA control bar only for `ena_host`.
- **Create** `apps/backend/src/services/livekit/livekit-egress.service.ts`
  - Inject config; wrap `EgressClient` from `livekit-server-sdk`.
  - `startRoomRecording(roomName)` → room-composite egress to S3; returns `{ egressId, ... }`.
  - `stopRoomRecording(egressId)` → stops; returns output location/metadata for persistence.
- **Modify** `apps/backend/src/config/env.config.ts` — add egress/S3 output env vars
  (bucket, region, access creds or reuse existing S3 config; LiveKit egress endpoint if separate).

## Implementation notes

- Reuse existing `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` / `LIVEKIT_URL`. The `EgressClient` is
  constructed from the host + key/secret.
- Prefer room-composite egress (single composited MP4) → S3 output config. Map the resulting object
  into the existing `fileObjects` storage convention in B08.
- Keep the egress service generic (room name in/out); hearing-specific orchestration lives in B08.

## Acceptance criteria

- Token metadata distinguishes `ena_host` from `hearing_applicant`; existing notarial token minting
  unchanged.
- `LiveKitEgressService` exposes start/stop and is injectable.
- New env vars validated in `env.config.ts`; backend boots with them set.

## Commit

`feat(commission-hearing): add livekit hearing roles and egress service [B07]`
