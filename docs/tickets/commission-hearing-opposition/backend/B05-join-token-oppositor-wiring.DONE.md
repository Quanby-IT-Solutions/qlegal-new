# B05 — wiring: oppositor join-token / lobby + no-show rule

**Layer:** backend
**Depends on:** B04; **and payment feature B05** (same `issueJoinToken` method — land payment first)

## Problem

An oppositor with a valid access token must be able to pass lobby-check and get a join-token with the
`hearing_oppositor` role, bypassing the applicant payment gate. Encode the "no-show → deny opposition,
proceed to grant" rule.

## Reference

`commission-hearings.service.ts` — `issueJoinToken` (~196-242), `lobbyCheck` (~262-299, invite-token
branch ~273-282), `inviteApplicant` token hashing. Payment gate from payment-feature B05.

## Files

- **Edit:** `apps/backend/src/modules/v1/commission-hearings/commission-hearings.service.ts`

## Implementation

1. `lobbyCheck`: add an oppositor branch — if `oppositionToken` matches a non-expired `accessTokenHash`
   for an opposition on this room, return `ok` with role oppositor (mirror the applicant invite branch).
2. `issueJoinToken`: resolve oppositor role when `ctx.userId === opposition.oppositorUserId` OR a valid
   `oppositionToken` matches. Mint with LiveKit role `hearing_oppositor`. **Oppositors bypass the
   applicant payment gate** (gate only applies to `participantRole === "applicant"`).
3. No-show rule: in `decideOpposition` (B04) with `outcome="denied_no_show"` and not `excused`, set
   the opposition status accordingly; document that the ENA then proceeds to grant via the decision
   feature (keep as two explicit actions — do not auto-cascade the grant).

## Acceptance criteria

- [ ] Oppositor with a valid token passes lobby-check and gets an `hearing_oppositor` join-token.
- [ ] Oppositor is not blocked by the applicant payment gate.
- [ ] `denied_no_show` decision records correctly; excused flag respected.
- [ ] No regression to applicant/ENA join paths or the payment gate.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): wire oppositor join + no-show rule [B05]`
