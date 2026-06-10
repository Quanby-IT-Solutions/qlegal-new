# B04 — service+controller: opposition lifecycle

**Layer:** backend service + controller
**Depends on:** B02, B03

## Problem

Implement filing, listing, forwarding, granting hearing access, and deciding oppositions.

## Reference

`commission-hearings.service.ts` — `inviteApplicant` (~244-260) + `hashInviteToken` (~612-614) to
reuse for oppositor access; `assertCommissionHearingAdminRole` (lib); `EventsService` emit pattern.

## Files

- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.service.ts`
- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.controller.ts`
  (or the enp-commission-applications controller for `file`/`list`, matching the route paths in B03)

## Implementation

1. `fileOpposition(ctx, input)`: validate the application exists and the hearing hasn't ended;
   insert opposition (`status:"filed"`, `oppositorUserId: ctx.userId ?? null`, `hearingRoomId` from
   the application's `summaryHearingRoomId`). Emit `commission-hearing:opposition-updated`.
2. `listOppositions(ctx, { id })`: assert admin; return oppositions for the application.
3. `forwardOpposition(ctx, ...)`: assert admin; set `status:"forwarded"`; (email send optional/stub);
   emit update. Surfaces a copy to the applicant per the rules.
4. `grantOppositorAccess(ctx, ...)`: assert admin; mint token + hash (reuse `hashInviteToken`), set
   `accessTokenHash`/`accessExpiresAt`, `status:"access_granted"`; return `{ inviteUrl, expiresAt }`
   pointing at the hearing lobby with `?oppositionToken=`.
5. `decideOpposition(ctx, { oppositionId, outcome, excused })`: assert admin; set status to
   `sustained`/`overruled`/`denied_no_show`; set `nonAppearanceExcused` when `excused`.

## Acceptance criteria

- [ ] File/list/forward/grant-access/decide all work with admin guards where required.
- [ ] `grantOppositorAccess` returns a token URL mirroring the applicant invite.
- [ ] `commission-hearing:opposition-updated` emitted on changes.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): implement opposition service [B04]`
