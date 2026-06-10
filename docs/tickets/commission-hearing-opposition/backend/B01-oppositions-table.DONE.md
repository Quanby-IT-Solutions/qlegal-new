# B01 — db: `commissionHearingOppositions` table + status enum

**Layer:** db

## Problem

Oppositions must be persisted: who filed, grounds, the verified written opposition document, an
optional SPA/board-resolution for representatives, an access token to join the hearing, and outcome.

## Reference

`packages/db/src/schema.ts` — `commissionHearingRooms` (1391-1438), especially the invite token
columns `applicantInviteTokenHash`/`applicantInviteExpiresAt` (~1426-1427) to mirror; `fileObjects`,
`users`, `enpCommissionApplications`.

## Files

- **Edit:** `packages/db/src/schema.ts`
- **Generate:** migration via `pnpm --filter @repo/db generate`

## Implementation

1. Export `commissionHearingOppositionStatusEnum =
["filed", "forwarded", "access_granted", "appeared", "denied_no_show", "sustained", "overruled"] as const`.
2. New table `commissionHearingOppositions`:
   - `id` text PK
   - `applicationId` text NOT NULL FK → `enpCommissionApplications.id` (cascade)
   - `hearingRoomId` text nullable FK → `commissionHearingRooms.id` (set null)
   - `oppositorName` text NOT NULL
   - `oppositorEmail` text NOT NULL
   - `oppositorUserId` text nullable FK → `users.id` (set null)
   - `grounds` text NOT NULL
   - `verifiedDocumentFileObjectId` text NOT NULL FK → `fileObjects.id`
   - `representativeDocumentFileObjectId` text nullable FK → `fileObjects.id` (set null)
   - `status` text NOT NULL default `"filed"` `$type<(typeof commissionHearingOppositionStatusEnum)[number]>()`
   - `accessTokenHash` text nullable, `accessExpiresAt` timestamp nullable (mirror applicant invite)
   - `nonAppearanceExcused` boolean NOT NULL default false
   - `createdAt` / `updatedAt`
   - Indexes: `..._application_id_idx`, `..._hearing_room_id_idx`, `..._status_idx`, `..._oppositor_email_idx`.
3. Run generate; verify migration + journal.

## Acceptance criteria

- [ ] Table + enum + indexes created; FKs correct.
- [ ] Migration generated, journal updated.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add commission_hearing_oppositions table [B01]`
