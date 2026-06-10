# B03 — DB: link application → hearing room

**Layer:** db
**Depends on:** B02

## Goal

Link a commission application to its hearing room and deprecate the old appointment link.

## Files to create / modify

- **Modify** `packages/db/src/schema.ts`
  - Add `summaryHearingRoomId` (text → `commissionHearingRooms.id`, `onDelete: "set null"`, nullable)
    to `enpCommissionApplications`.
  - Add `@deprecated` JSDoc to the existing `summaryHearingAppointmentId` column (kept for rollback /
    legacy reads — do NOT drop it).
  - Add index `enp_commission_applications_summary_hearing_room_id_idx`.
- **Generate** `packages/db/src/migrations/<timestamp>_commission_app_hearing_room_link/`.

## Implementation notes

- New column is nullable; no backfill required. Existing applications keep their (deprecated)
  `summaryHearingAppointmentId` until a later cleanup release.

## Acceptance criteria

- `enpCommissionApplications.summaryHearingRoomId` exists, nullable, FK + index present.
- `summaryHearingAppointmentId` retained and marked deprecated.
- Migration generated; `_journal.json` updated; existing data intact.

## Commit

`feat(commission-hearing): link application to hearing room [B03]`
