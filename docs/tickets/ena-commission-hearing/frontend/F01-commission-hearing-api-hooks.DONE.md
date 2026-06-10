# F01 — Frontend: commission hearing API hooks

**Layer:** frontend
**Depends on:** B05

## Goal

TanStack Query hooks for the `commissionHearing.*` contract.

## Files to create / modify

- **Create** `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`:
  - `useCommissionHearingQuery(id)` → `orpc.commissionHearing.get.queryOptions(...)`
  - `useCommissionHearingLobbyCheckMutation()` → `lobbyCheck.mutationOptions(...)`
  - `useIssueHearingJoinTokenMutation()` → `issueJoinToken.mutationOptions(...)`
  - `useOpenHearingMutation()` → `openSession.mutationOptions(...)` (invalidate `get.key()`)
  - `useEndHearingMutation()` → `endSession.mutationOptions(...)` (invalidate `get.key()`)
  - `useInviteApplicantMutation()` → `inviteApplicant.mutationOptions(...)`
  - `useHearingChatQuery(id)` → `listChat.queryOptions(...)`
  - `useSendHearingChatMutation()` → `sendChat.mutationOptions(...)`
  - (optional) `useEnaHearingQueueQuery()` → `listForEna.queryOptions(...)`

## Implementation notes

- Follow `apps/web/features/appointments/api/meeting.hooks.ts` for `staleTime`, `enabled` guards, and
  `queryClient.invalidateQueries({ queryKey: orpc.commissionHearing.*.key() })` on success.
- Import `orpc` from `@/services/orpc/client`.

## Acceptance criteria

- Hooks typecheck against the contract; `pnpm --filter web typecheck` passes.
- No barrel file; direct imports only.

## Commit

`feat(commission-hearing): add web api hooks [F01]`
