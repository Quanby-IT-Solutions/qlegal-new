# B03 — contracts: opposition file / list / forward / grant-access / decide

**Layer:** contracts
**Depends on:** B01

## Problem

Typed contracts for the opposition lifecycle, plus extending join-token/lobby-check inputs to accept
an oppositor access token.

## Reference

`packages/contracts/src/modules/v1/commission-hearings/commission-hearings.contract.ts` + `.schema.ts`
(invite/join-token/lobby-check shapes). Registration: `v1.contract.ts`.

## Files

- **Edit:** `commission-hearings.schema.ts`
- **Edit:** `commission-hearings.contract.ts`
- **Edit:** the file-upload `purpose` enum (search `commission_application` in contracts) — add
  `commission_opposition`.

## Implementation

1. `OppositionSchema` (mirror the table): id, applicationId, hearingRoomId, oppositorName,
   oppositorEmail, grounds, verifiedDocumentFileObjectId, representativeDocumentFileObjectId, status,
   nonAppearanceExcused, createdAt.
2. Routes:
   - `fileOpposition`: `POST /enp-commission-applications/{id}/oppositions`, input
     `{ applicationId, oppositorName, oppositorEmail, grounds, verifiedDocumentFileObjectId, representativeDocumentFileObjectId? }`
     → `OppositionSchema`. Any authenticated user.
   - `listOppositions`: `GET /enp-commission-applications/{id}/oppositions` → `OppositionSchema[]` (ENA).
   - `forwardOpposition`: `POST /commission-hearings/{id}/oppositions/{oppositionId}/forward` → `OppositionSchema`.
   - `grantOppositorAccess`: `POST /commission-hearings/{id}/oppositions/{oppositionId}/grant-access`
     → `{ inviteUrl: string, expiresAt: string }` (mirror `inviteApplicant`).
   - `decideOpposition`: `POST /commission-hearings/{id}/oppositions/{oppositionId}/decision`, input
     `{ outcome: "sustained" | "overruled" | "denied_no_show", excused?: boolean }` → `OppositionSchema`.
3. Extend `issueJoinToken` and `lobbyCheck` inputs with optional `oppositionToken: z.string().optional()`.
4. Add `commission_opposition` to the file-upload purpose enum.

## Acceptance criteria

- [ ] All routes + `OppositionSchema` registered; join-token/lobby-check accept `oppositionToken`.
- [ ] File purpose enum includes `commission_opposition`.
- [ ] Types compile end-to-end.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add opposition contracts [B03]`
