# F02 — frontend: Notice of Hearing outcome page + shell

**Layer:** web
**Depends on:** F01

## Problem

The core user ask: a post-hearing **Notice of Hearing** page (not the lobby) where the outcome is
shown and the ENA gets buttons for granting and opposition handling.

## Reference

Existing public hearing pages: `app/(public)/commission-hearings/[id]/lobby/page.tsx` and
`.../meeting/page.tsx` (pattern: `await params`, optional `searchParams.invite`, render a client
`*-content` component). Role detection via `lobbyCheck` / hearing DTO.

## Files

- **Create:** `apps/web/app/(public)/commission-hearings/[id]/notice/page.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-notice-content.tsx`

## Implementation

1. Page: mirror the lobby page (resolve `params.id`, optional invite token), render
   `<CommissionHearingNoticeContent id={id} />`.
2. Content component (client): load hearing + application/commission via F01 hooks; resolve viewer role.
   Layout:
   - Header: "Notice of Hearing" + applicant name + hearing date/time.
   - Outcome state: **pending decision** / **granted** (show certificate — F04) / **denied** (+ reason).
   - ENA-only action area: mount the decision panel (F03) and the opposition list (opposition F03)
     — leave a clearly-marked slot for the opposition section to be filled by that feature.
   - Applicant/oppositor: read-only outcome.
3. Do NOT redirect back to the lobby from this page (prevents the loop F05 fixes).

## Acceptance criteria

- [ ] `/commission-hearings/[id]/notice` renders the outcome for applicant + ENA roles.
- [ ] Pending / granted / denied states render distinctly.
- [ ] No redirect back to lobby.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add notice of hearing outcome page [F02]`
