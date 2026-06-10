# F01 — frontend: opposition hooks

**Layer:** web
**Depends on:** B03, B04

## Problem

Hooks for filing, listing, forwarding, granting access, and deciding oppositions.

## Reference

`apps/web/features/commission-hearing/api/commission-hearing.hooks.ts` conventions (`orpc as any`,
`invalidateCommissionHearing`). `useInviteApplicantMutation` is the analogue for grant-access.

## Files

- **Edit:** `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`

## Implementation

- `useCommissionOppositionsQuery(applicationId)` → `orpc.commissionHearing.listOppositions`.
- `useFileCommissionOppositionMutation()` → `orpcClient.commissionHearing.fileOpposition`.
- `useForwardCommissionOppositionMutation()` → `orpcClient.commissionHearing.forwardOpposition`.
- `useGrantOppositorAccessMutation()` → `orpcClient.commissionHearing.grantOppositorAccess`
  (returns `{ inviteUrl, expiresAt }`).
- `useMarkCommissionOppositionOutcomeMutation()` → `orpcClient.commissionHearing.decideOpposition`.

Invalidate the oppositions list key on every mutation success.

## Acceptance criteria

- [ ] Five hooks exported with correct oRPC paths + list invalidation.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add opposition hooks [F01]`
