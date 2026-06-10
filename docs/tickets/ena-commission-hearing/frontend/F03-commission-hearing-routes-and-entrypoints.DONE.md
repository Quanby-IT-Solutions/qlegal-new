# F03 — Frontend: routes + entry points

**Layer:** frontend
**Depends on:** F02, B09

## Goal

Wire routes and the ENA / applicant entry points into the new hearing UI.

## Files to create / modify

- **Create** `apps/web/app/(public)/commission-hearings/[id]/lobby/page.tsx` — renders
  `commission-hearing-lobby-content`.
- **Create** `apps/web/app/(public)/commission-hearings/[id]/meeting/page.tsx` — renders
  `commission-hearing-meeting-content`.
- **Modify** `apps/web/features/enp-commission-application/components/commission-summary-hearing-notice.tsx`
  — point the applicant CTA at `/commission-hearings/{roomId}/lobby` (use `roomId` from the updated
  schema).
- **Modify** `apps/web/features/enp-commission-application/components/commission-summary-hearing-schedule-form.tsx`
  — ensure it submits via the existing schedule endpoint (now backed by the hearing room) and reads
  back `roomId` / `lobbyPath`.
- **Modify** the admin commission-application detail page rendered by
  `apps/web/app/(admin)/admin/commission-applications/[id]/page.tsx` (and its content component) — add
  an ENA **"Open hearing"** link → `/commission-hearings/{roomId}/lobby`.

## Implementation notes

- Keep `app/` files to routing only (project rule) — business logic stays in the feature components.
- The public route group lets the applicant reach the lobby via the invite link; gate join server-side
  via `issueJoinToken` (party check), not via the route.

## Acceptance criteria

- ENA can go application detail → hearing lobby → open session.
- Applicant can go hearing notice → lobby → join.
- Routes render without importing appointment-meeting code paths.
- `pnpm --filter web typecheck` + `lint` pass.

## Commit

`feat(commission-hearing): add routes and entry points [F03]`
