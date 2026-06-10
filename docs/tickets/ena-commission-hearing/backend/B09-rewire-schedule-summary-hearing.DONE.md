# B09 — Backend: rewire `scheduleSummaryHearing`

**Layer:** backend
**Depends on:** B08

## Goal

Make scheduling a summary hearing create a `commission_hearing_rooms` row instead of an
`appointments` row.

## Files to create / modify

- **Modify** `apps/backend/src/modules/v1/enp-commission-applications/enp-commission-applications.service.ts`
  - Remove `upsertSummaryHearingAppointment` and its `appointments` usage.
  - Inject `CommissionHearingsService`; in `scheduleSummaryHearing` call
    `createRoomForApplication(applicationId, scheduledAt, instructions, enaUserId)`.
  - Update the `enpCommissionApplications` row: set `summaryHearingRoomId`; stop writing
    `summaryHearingAppointmentId` (leave null going forward).
  - Update `shapeMany` summaryHearing block to expose `roomId` and
    `lobbyPath = /commission-hearings/{roomId}/lobby` (replace the old appointment-based path).
  - Ensure the reviewer/scheduler gate accepts the `ena` role.
- **Modify** `apps/backend/src/modules/v1/enp-commission-applications/enp-commission-applications.module.ts`
  — import `CommissionHearingsModule`.
- **Modify** `packages/contracts/src/modules/v1/enp-commission-applications/enp-commission-applications.schema.ts`
  — add `roomId: z.string().nullable()` to `EnpCommissionSummaryHearingSchema`; keep `appointmentId`
  nullable + deprecated; update `lobbyPath` doc.

## Implementation notes

- Legacy applications with `summaryHearingAppointmentId` still read fine (deprecated field retained).
- One hearing per application is enforced by the unique `applicationId` (B02); make
  `createRoomForApplication` idempotent/upsert-like if re-scheduling is allowed (update scheduledAt/
  instructions on the existing room).

## Acceptance criteria

- Scheduling creates a `commission_hearing_rooms` row, **not** an `appointments` row.
- `summaryHearingRoomId` populated; `lobbyPath` points at `/commission-hearings/...`.
- Existing legacy applications still render.
- `pnpm --filter backend typecheck` + `pnpm --filter @repo/contracts build` pass.

## Commit

`feat(commission-hearing): create hearing room on schedule [B09]`
