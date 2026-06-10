# F03 — frontend: ENA opposition list + access/outcome dialogs

**Layer:** web
**Depends on:** F01; decision feature F02 (notice page) for mounting

## Problem

The ENA needs to view oppositions, forward them to the applicant, grant oppositors hearing access
(link), and mark outcomes — on both the admin detail page and the Notice of Hearing page.

## Reference

`commission-hearing-invite-dialog.tsx` (email + copy-link, `{inviteUrl, expiresAt}` result) is the
direct analogue for the access dialog.

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-opposition-list.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-opposition-access-dialog.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-opposition-outcome-dialog.tsx`
- **Edit:** `apps/web/features/admin/components/admin-commission-application-detail-content.tsx` (mount list)
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-notice-content.tsx` (mount list in ENA slot)

## Implementation

1. `commission-opposition-list.tsx`: per-row status, view verified/SPA docs, buttons "Forward to
   applicant", "Grant hearing access" (opens access dialog), "Mark outcome" (opens outcome dialog).
2. `commission-opposition-access-dialog.tsx`: mirror the invite dialog — email + copy-link; calls
   `useGrantOppositorAccessMutation`, shows the returned `inviteUrl`.
3. `commission-opposition-outcome-dialog.tsx`: choose `sustained`/`overruled`/`denied_no_show` (+
   excused toggle); calls `useMarkCommissionOppositionOutcomeMutation`.
4. Mount the list in the ENA action area of the notice page and on the admin detail page.

## Acceptance criteria

- [ ] ENA can list, forward, grant access (link), and mark outcomes from notice + detail pages.
- [ ] Access dialog returns a working oppositor link.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add ENA opposition management UI [F03]`
