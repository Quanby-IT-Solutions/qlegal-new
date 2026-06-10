# B02 — DB: commission hearing tables

**Layer:** db
**Depends on:** B01

## Goal

Create the dedicated tables that back a commission hearing session, fully separate from
`sessionRooms`/`appointments`.

## Files to create / modify

- **Modify** `packages/db/src/schema.ts` — add three tables and register them in the
  `defineRelations(...)` call and the exported `schema` object.
- **Generate** `packages/db/src/migrations/<timestamp>_commission_hearing_rooms/`.

### `commissionHearingRooms`

| column | type / notes |
|---|---|
| `id` | text uuid PK |
| `applicationId` | text → `enpCommissionApplications.id`, `onDelete: "cascade"`, **UNIQUE** (one hearing per application = single applicant) |
| `enaUserId` | text → `users.id`, `onDelete: "restrict"` |
| `applicantUserId` | text → `users.id`, `onDelete: "restrict"` |
| `livekitRoomName` | text, **unique** (e.g. `qlegal-hearing-${id}`) |
| `scheduledAt` | timestamp, nullable |
| `instructions` | text, nullable |
| `status` | text `$type<"scheduled" \| "in_session" \| "ended" \| "cancelled">`, default `"scheduled"` |
| `startedAt` | timestamp, nullable |
| `endedAt` | timestamp, nullable |
| `recordingEgressId` | text, nullable (LiveKit egress id) |
| `recordingFileObjectId` | text → `fileObjects.id`, nullable (persisted recording) |
| `recordingStartedAt` | timestamp, nullable |
| `recordingStoppedAt` | timestamp, nullable |
| `applicantInviteTokenHash` | text, nullable |
| `applicantInviteExpiresAt` | timestamp, nullable |
| `createdAt` / `updatedAt` | timestamps (follow existing helper pattern) |

Indexes: unique on `applicationId`, unique on `livekitRoomName`, plus indexes on `enaUserId`,
`applicantUserId`, `status`, `scheduledAt`.

### `commissionHearingMessages`

`id` PK, `hearingRoomId` → `commissionHearingRooms.id` (cascade), `senderUserId` → `users.id`,
`body` text, `createdAt`. Index on (`hearingRoomId`, `createdAt`).

### `commissionHearingRoomParticipants`

Join audit, mirrors `sessionRoomGuests`: `hearingRoomId` → `commissionHearingRooms.id` (cascade),
`userId` → `users.id`, `joinedAt` timestamp. Composite PK (`hearingRoomId`, `userId`).

## Implementation notes

- Follow existing column/relation idioms in `schema.ts` (timestamp helpers, `text("id")` uuid
  defaults, `defineRelations` wiring). No barrel changes needed.
- `recordingFileObjectId` reuses the existing `fileObjects` table (purpose can be `session_recording`
  or a new `commission_hearing_recording`).

## Acceptance criteria

- All three tables compile and are registered in relations + schema export.
- `applicationId` is UNIQUE (enforces one hearing per application).
- Migration generated with FKs + indexes; `_journal.json` updated.
- `enpCommissionApplications` is NOT modified in this ticket (that is B03).

## Commit

`feat(commission-hearing): add commission hearing tables [B02]`
