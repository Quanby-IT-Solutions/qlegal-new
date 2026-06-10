# B04 — service+controller: grant (issue commission) / deny / getCommission

**Layer:** backend service + controller
**Depends on:** B02, B03

## Problem

Implement the ENA decision: grant issues a commission and approves the application; deny rejects it.
Grant requires the hearing to have ended.

## Reference

`enp-commission-applications.service.ts` — `assertCanReview` (~274-281), `assertCanView` (~266-272),
`shapeMany` (~283-372). Room load via `summaryHearingRoomId` → `commissionHearingRooms`. Term helper
from B02. Use `db.transaction`.

## Files

- **Edit:** `apps/backend/src/modules/v1/enp-commission-applications/enp-commission-applications.service.ts`
- **Edit:** `apps/backend/src/modules/v1/enp-commission-applications/enp-commission-applications.controller.ts`

## Implementation

1. `grant(ctx, input)`:
   - `assertCanReview(ctx, app)`.
   - Load the hearing via `app.summaryHearingRoomId`; require `status === "ended"` else
     `ORPCError("BAD_REQUEST", "Hearing must be ended before granting")`.
   - Reject if already `approved`/`rejected`.
   - `commissionDate = input.commissionDate ? new Date(...) : new Date()`;
     `termEndDate = computeCommissionTermEnd(commissionDate)`.
   - In a transaction: insert `enpCommissions` (`status:"active"`, `issuedByUserId: ctx.userId`,
     `certificateFileObjectId: input.certificateFileObjectId ?? null`); update application
     `status = "approved"`.
   - Return shaped application (with `commission`).
2. `deny(ctx, input)`: `assertCanReview`; reject if finalized; set `status="rejected"`,
   `decisionReason = input.reason ?? null`.
3. `getCommission(ctx, { id })`: `assertCanView`; return the `enpCommissions` row (or 404).
4. Extend `shapeMany` to left-join `enpCommissions` → populate `commission`; include `hearingStatus`
   from the joined room.
5. Add controller methods for the 3 routes.

## Acceptance criteria

- [ ] Grant on an ended hearing inserts a commission (term end = Dec 31 of next year) + sets `approved`.
- [ ] Grant before hearing ended → `BAD_REQUEST`; double-decision → rejected.
- [ ] Deny sets `rejected` + stores reason.
- [ ] `get`/list now expose `commission` + `hearingStatus`.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): implement grant/deny + commission issuance [B04]`
