# B02 — livekit: add `hearing_oppositor` role

**Layer:** backend

## Problem

Oppositors join the same LiveKit room as the applicant and ENA but need a distinct role label. The
participant-role union currently only has the host/applicant roles.

## Reference

`apps/backend/src/services/livekit/livekit-token.service.ts:6-11` — `LiveKitParticipantRole` union
and grant mapping (`admin_host`, `hearing_applicant`).

## Files

- **Edit:** `apps/backend/src/services/livekit/livekit-token.service.ts`

## Implementation

1. Add `"hearing_oppositor"` to the `LiveKitParticipantRole` union.
2. Grants are identical to the applicant (publish camera/mic/screen, subscribe, publish data) — map
   it to the same grant set; only the role metadata string differs.

## Acceptance criteria

- [ ] `hearing_oppositor` is a valid role and mints a token with publish/subscribe grants.
- [ ] Existing roles unchanged.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add hearing_oppositor livekit role [B02]`
