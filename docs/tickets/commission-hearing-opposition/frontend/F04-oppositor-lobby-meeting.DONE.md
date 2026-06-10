# F04 — frontend: role-aware lobby/meeting for oppositor (integration cap)

**Layer:** web
**Depends on:** F03; payment F03; decision F05 (do this LAST)

## Problem

An oppositor uses their access link to join the hearing. The lobby and meeting are currently
hard-coded to two roles (admin | applicant). Make them role-aware so oppositors join correctly,
without payment, with the right badge, and with the same ended→notice redirect.

## Reference

Binary role checks to generalize:

- `commission-hearing-meeting-content.tsx` role label (~171), `returnHref` (~36-39).
- `commission-hearing-control-bar.tsx` (~23).
- `commission-hearing-lobby-content.tsx` `isApplicantParticipant` (~148), join flow (~85-110).
  `ws-client.ts` for the `commission-hearing:opposition-updated` event.

## Files

- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-lobby-content.tsx`
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-control-bar.tsx`
- **Edit:** `apps/web/services/ws/ws-client.ts`

## Implementation

1. Lobby: read `oppositionToken` from the URL; pass to `lobbyCheck`/`issueJoinToken`. Treat oppositor
   like applicant for shell/geo/liveness, but **do NOT require payment** for oppositor (payment gate
   keys strictly on `role === "applicant"`). Ended branch → notice page (consistent with decision F05).
2. Meeting: make `roleLabel` and any `participantRole === "admin" ? ... : "Applicant"` checks
   three-way (admin / applicant / oppositor); degrade gracefully if the enum value arrives before/after.
3. Control bar: no oppositor-specific host actions (oppositor only gets Leave).
4. Add `commission-hearing:opposition-updated` to `ws-client.ts` (interface + forward).

## Acceptance criteria

- [ ] Oppositor with an access link joins the lobby and meeting with an "Oppositor" badge, no payment.
- [ ] Applicant/ENA paths and the payment gate unaffected; no redirect loops.
- [ ] Ended hearing routes oppositor to the notice page too.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): role-aware lobby/meeting for oppositor [F04]`
