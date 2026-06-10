# B04 — Contracts: commission hearing schemas

**Layer:** contracts
**Depends on:** none (can run parallel to B01–B03; merge before B05)

## Goal

Define the Zod schemas for the new `commissionHearing` API namespace.

## Files to create / modify

- **Create** `packages/contracts/src/modules/v1/commission-hearings/commission-hearings.schema.ts`.

### Schemas

- `CommissionHearingStatusEnum = z.enum(["scheduled","in_session","ended","cancelled"])`
- `CommissionHearingParticipantRoleEnum = z.enum(["ena","applicant"])`
- `CommissionHearingSchema` — `id`, `applicationId`, `enaUserId`, `applicantUserId`, `applicantName`,
  `applicantEmail`, `livekitRoomName`, `scheduledAt` (nullable), `instructions` (nullable), `status`,
  `startedAt` (nullable), `endedAt` (nullable), `recordingActive` (boolean), `lobbyPath`, plus the
  shared timestamp fields (reuse `...TimestampFields` helper as other schemas do).
- `CommissionHearingIdSchema = z.object({ id: z.coerce.string() })`
- `ScheduleCommissionHearingSchema` — `applicationId`, `scheduledAt` (datetime w/ offset),
  `instructions` (optional). (Used by B09 rewire.)
- `CommissionHearingJoinTokenSchema` — `token`, `livekitUrl`, `livekitRoomName`, `hearingRoomId`,
  `participantRole` (`ena`/`applicant`), `displayName`. Mirrors existing `JoinTokenPayloadSchema`.
- `InviteCommissionApplicantSchema` — `id` (hearing room id), `sendEmail` (boolean),
  `recipientEmail` (optional email).
- `CommissionHearingLobbyCheckInputSchema` / `CommissionHearingLobbyCheckResultSchema` — minimal,
  typed outcome (`ok` / reason), NO KYC/liveness/location variants.
- `CommissionHearingChatMessageSchema` + `SendCommissionHearingChatSchema`.
- Export all inferred types via `z.infer`.

## Implementation notes

- Pure Zod only — **no** `@orpc/contract` imports in the schema file (matches `sessions.schema.ts`).
- Use `.js` extensions on relative imports (NodeNext).
- Follow naming + timestamp-field conventions already present in
  `packages/contracts/src/modules/v1/sessions/sessions.schema.ts`.

## Acceptance criteria

- File compiles; `pnpm --filter @repo/contracts build` passes.
- All schemas + inferred types exported.

## Commit

`feat(commission-hearing): add commission hearing contract schemas [B04]`
