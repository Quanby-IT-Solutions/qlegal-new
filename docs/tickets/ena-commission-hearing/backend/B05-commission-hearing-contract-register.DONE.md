# B05 — Contracts: contract + register in v1

**Layer:** contracts
**Depends on:** B04

## Goal

Expose the `commissionHearing.*` oRPC contract and register it in the v1 router.

## Files to create / modify

- **Create** `packages/contracts/src/modules/v1/commission-hearings/commission-hearings.contract.ts`
  exporting `commissionHearingsContract` (object of `oc.route(...)` entries, mirroring
  `sessions.contract.ts`):

| key | method / path | notes |
|---|---|---|
| `get` | GET `/commission-hearings/{id}` | → `CommissionHearingSchema` |
| `listMine` | GET `/commission-hearings/mine` | applicant's hearings |
| `listForEna` | GET `/commission-hearings/ena-queue` | ENA list |
| `openSession` | POST `/commission-hearings/{id}/open` | ENA: set `in_session`, start egress |
| `endSession` | POST `/commission-hearings/{id}/end` | ENA: end, stop egress, **no doc gate** |
| `issueJoinToken` | POST `/commission-hearings/{id}/join-token` | ENA or applicant → `CommissionHearingJoinTokenSchema` |
| `inviteApplicant` | POST `/commission-hearings/{id}/invite` | → `{ inviteUrl, expiresAt }` |
| `lobbyCheck` | POST `/commission-hearings/{id}/lobby-check` | typed outcome |
| `recordingStarted` | POST `/commission-hearings/{id}/recording/started` | egress bookkeeping |
| `recordingStopped` | POST `/commission-hearings/{id}/recording/stopped` | egress bookkeeping |
| `listChat` | GET `/commission-hearings/{id}/chat` | messages |
| `sendChat` | POST `/commission-hearings/{id}/chat` | persisted + WS fan-out |

- **Modify** `packages/contracts/src/modules/v1/v1.contract.ts` — import `commissionHearingsContract`
  and add `commissionHearing: commissionHearingsContract` to the router (next to
  `enpCommissionApplication`).

## Implementation notes

- Use `oc.route(...).input(...).output(...)` exactly as `sessions.contract.ts` does; import schemas
  from B04 with `.js` extensions.
- Keep `tags: ["Commission Hearings"]` for OpenAPI grouping.

## Acceptance criteria

- `V1Contract` includes `commissionHearing`; `orpc.commissionHearing.*` is available to the web client
  after build.
- `pnpm --filter @repo/contracts build` + root `pnpm typecheck` pass.

## Commit

`feat(commission-hearing): register commission hearing contract [B05]`
