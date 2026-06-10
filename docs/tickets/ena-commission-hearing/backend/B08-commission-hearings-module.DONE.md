# B08 — Backend: commission-hearings module

**Layer:** backend
**Depends on:** B02, B03, B05, B06, B07

## Goal

Implement the NestJS module that runs the hearing session, reusing LiveKit transport + egress, with
**no** coupling to appointments, payment, or document/ENB signing.

## Files to create / modify

- **Create** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.service.ts`
- **Create** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.controller.ts`
- **Create** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.module.ts`
- **Modify** `apps/backend/src/modules/v1/v1.module.ts` — register `CommissionHearingsModule`.

### Service (`CommissionHearingsService`)

Inject `LiveKitTokenService`, `LiveKitEgressService`, `EventsService`, DB.

- `getOne(ctx, id)` — load + shape; visible to ENA or the applicant party.
- `listMine(ctx)` — applicant's hearings.
- `listForEna(ctx)` — `assertEnaRole`; ENA queue.
- `openSession(ctx, id)` — `assertEnaRole`; set `status="in_session"`, `startedAt`; call
  `livekitEgress.startRoomRecording(livekitRoomName)`, store `recordingEgressId` + `recordingStartedAt`;
  emit WS `commission-hearing:opened`. Returns DTO with `recordingActive=true`.
- `endSession(ctx, id)` — `assertEnaRole`; set `status="ended"`, `endedAt`;
  `livekitEgress.stopRoomRecording(recordingEgressId)`, persist output as a `fileObjects` row, set
  `recordingFileObjectId` + `recordingStoppedAt`; emit WS `commission-hearing:ended`.
  **No payment/signing gate — must end on command with no document present.**
- `issueJoinToken(ctx, id)` — allow only if `ctx.userId === enaUserId` (role `ena_host`) or
  `ctx.userId === applicantUserId` (role `hearing_applicant`); require `status==="in_session"`.
  **No KYC / liveness / location gating** — auth + party membership only. Mint via `LiveKitTokenService`.
- `inviteApplicant(ctx, id, { sendEmail, recipientEmail })` — `assertEnaRole`; mint hashed invite token
  → store `applicantInviteTokenHash` + `applicantInviteExpiresAt`; build URL
  `/commission-hearings/{id}/lobby?invite=...`; optionally email via existing email adapter.
- `lobbyCheck(ctx, id)` — minimal typed outcome (party + status). No identity pipeline.
- `listChat` / `sendChat` — persist to `commissionHearingMessages`; broadcast via
  `EventsService.emitToSession(hearingRoomId, "commission-hearing:chat", msg)`.
- `recordingStarted` / `recordingStopped` — bookkeeping endpoints (timestamps + WS notice for the
  recording-notice overlay) in case the UI needs explicit signals.
- `createRoomForApplication(applicationId, scheduledAt, instructions, enaUserId)` — **public**, used by
  B09. Resolves the applicant from the application, inserts a `commissionHearingRooms` row with
  `livekitRoomName = qlegal-hearing-${roomId}`, returns the row.
- `shapeMany(rows)` — build DTO; resolve applicant name/email from `users`/`enpProfiles` (same pattern
  as the commission applications service).

### Controller

`@Implement(v1.commissionHearing.*)` handlers using `implement().handler()`, resolving the auth session
+ qlegal context exactly like `sessions.controller.ts`.

### Module

Providers `[CommissionHearingsService, LiveKitTokenService, LiveKitEgressService]`; import
`EventsModule` and whatever email/DB providers the pattern requires; export `CommissionHearingsService`
(needed by B09).

## Implementation notes

- **Forbidden imports:** `AppointmentsService`, payment services, signing/ENB services. Keep the module
  self-contained on top of LiveKit + Events + DB.
- Follow `sessions.controller.ts` / `sessions.service.ts` for context resolution, error shapes
  (`ORPCError`), and WS emit patterns.

## Acceptance criteria

- All `commissionHearing.*` endpoints resolve.
- Join token issued only to ENA + the single applicant; requires `in_session`.
- `endSession` never blocked by documents/payment; egress stops + recording persisted as `fileObject`.
- Chat/WS scoped to `hearingRoomId`.
- No appointment/payment/signing imports; `pnpm --filter backend typecheck` + `lint` pass.

## Commit

`feat(commission-hearing): add commission hearings module [B08]`
