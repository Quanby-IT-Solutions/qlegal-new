# B01 — db: add `commission_hearing` purpose + `hearingRoomId` to payment_intents

**Layer:** db

## Problem

Hearing payments must be stored, but `paymentIntents` only links to appointments (`appointmentId`)
and its `purpose` union has no commission-hearing value. We reuse the table rather than add a new one.

## Reference

`packages/db/src/schema.ts:541-580` — `paymentIntents` table. `appointmentId` column at `562-564`
(`onDelete: "set null"`), purpose union at `560`, indexes at `575-579` (note `payment_intents_appointment_id_idx`).

## Files

- **Edit:** `packages/db/src/schema.ts`
- **Generate:** migration via `pnpm --filter @repo/db generate`

## Implementation

1. Add `"commission_hearing"` to the `purpose` `$type` union (schema.ts:560), e.g.
   `.$type<"exam_retake" | "meeting_session" | "commission_hearing" | "other">()`.
2. Add a nullable FK column mirroring `appointmentId`:
   ```ts
   hearingRoomId: t
     .text("hearing_room_id")
     .references(() => commissionHearingRooms.id, { onDelete: "set null" }),
   ```
   Place it next to `appointmentId`. `commissionHearingRooms` is already defined in the same file
   (schema.ts:1391-1438) — ensure ordering/declaration allows the reference (use a thunk, as the
   existing FKs do).
3. Add an index alongside the others: `payment_intents_hearing_room_id_idx` on `hearingRoomId`.
4. Run `pnpm --filter @repo/db generate`; verify the migration + journal are updated.

## Acceptance criteria

- [ ] `paymentIntents.purpose` accepts `"commission_hearing"` at the type level.
- [ ] `hearingRoomId` FK column + index exist; migration generated with journal updated.
- [ ] No existing data affected (additive nullable column).
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add commission_hearing payment purpose + hearing FK [B01]`
