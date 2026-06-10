# F01 — frontend: hook to load the hearing's application + documents

**Layer:** web

## Problem

The meeting room knows its `hearingRoomId` and (from the hearing DTO) the `applicationId`, but has no
hook to load the application's submitted documents for in-hearing review.

## Reference

- `apps/web/features/enp-commission-application/api/enp-commission-application.hooks.ts:27-32`
  (`useEnpCommissionApplicationQuery` — fetches application + documents array).
- Hearing DTO `applicationId`: `commission-hearings.schema.ts:11` (already on the query result).

## Files

- **Edit:** `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`
  (re-export / thin wrapper) OR reuse `useEnpCommissionApplicationQuery` directly in F02.

## Implementation

1. Add `useHearingApplicationQuery(applicationId: string | undefined)` that wraps
   `orpc.enpCommissionApplication.get` (enabled only when `applicationId` is set). It returns the
   application with its `documents` (requirementKey, fileObjectId, mimeType) + `qualificationsStatement`,
   `citizenship`, `ulasComplianceNumber`, `undertakingRules`, `undertakingDataSharing`.
2. If a thin wrapper adds no value over `useEnpCommissionApplicationQuery`, skip the wrapper and note
   that F02 consumes the existing hook directly — keep this ticket as the "wire the query in" step.

## Acceptance criteria

- [ ] A hook returns the hearing's application + documents, keyed off `applicationId` from the hearing DTO.
- [ ] Query disabled until `applicationId` is known.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): load hearing application documents [F01]`
