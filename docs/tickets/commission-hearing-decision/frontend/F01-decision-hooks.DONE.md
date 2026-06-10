# F01 — frontend: decision hooks

**Layer:** web
**Depends on:** B03, B04

## Problem

Hooks for the outcome page and admin detail to read decision/commission state and run grant/deny.

## Reference

`apps/web/features/commission-hearing/api/commission-hearing.hooks.ts` (conventions);
`enp-commission-application` hooks for application queries.

## Files

- **Edit:** `apps/web/features/commission-hearing/api/commission-hearing.hooks.ts`
  (or the enp-commission-application hooks file, wherever the application get/list hooks live)

## Implementation

- `useCommissionApplicationCommissionQuery(applicationId)` → `orpc.enpCommissionApplication.getCommission`.
- `useGrantCommissionMutation()` → `orpcClient.enpCommissionApplication.grant`; on success invalidate
  the application get/list keys + admin queue + the commission query.
- `useDenyCommissionMutation()` → `orpcClient.enpCommissionApplication.deny`; same invalidations.

Decision/commission is event-light — do NOT poll these queries.

## Acceptance criteria

- [ ] Three hooks exported with correct oRPC paths and invalidations.
- [ ] No polling on decision/commission queries.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add decision hooks [F01]`
