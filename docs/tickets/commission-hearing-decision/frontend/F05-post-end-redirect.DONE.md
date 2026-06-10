# F05 — frontend: redirect to notice page when hearing ends (kill lobby loop)

**Layer:** web
**Depends on:** F02

## Problem

Today, ending a hearing routes the ENA to `/admin/commission-applications` and the `:ended` ws
handler routes participants back via `returnHref` — and an ended hearing's lobby/missing-credentials
fallback links to the lobby again. The user wants everyone to land on the **notice** page instead,
with no lobby loop.

## Reference

`apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`:
- `endSession()` → `router.replace("/admin/commission-applications")` (~130-141).
- `commission-hearing:ended` handler → `router.replace(returnHref(payload))` (~106-112).
- "Missing join credentials" fallback link → lobby (~149-155).

## Files

- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`

## Implementation

1. Define `noticeHref = /commission-hearings/${id}/notice`.
2. `endSession()` → `router.replace(noticeHref)` after `endHearing.mutateAsync`.
3. `commission-hearing:ended` handler → `router.replace(noticeHref)` for ALL participants (applicant,
   ENA, oppositor) instead of `returnHref`.
4. Missing-credentials fallback: when the hearing is `ended`, link to `noticeHref`, not the lobby.

## Acceptance criteria

- [ ] Ending a hearing sends the ENA and the applicant to the notice page.
- [ ] Reloading an ended hearing's meeting/lobby does not loop back to the lobby.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): redirect to notice page on hearing end [F05]`
