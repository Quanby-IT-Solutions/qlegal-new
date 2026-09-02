# IEN-5 Update Return Paths Guided Tours And Links

**Epic:** `IEN`
**Priority:** Medium

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

Many frontend call sites still navigate to `/quicksign` or detect `/quicksign/docusign-return`. The canonical route should be `/ien-session`, but compatibility with old return paths should remain during the transition.

## User Story

As an ENP, I want every IEN session entry point, guided tour, return callback, and dashboard link to use `/ien-session` consistently.

## Acceptance Criteria

- Given document review approval succeeds, then it navigates to `/ien-session`.
- Given an ENP clicks a pending IEN session card, then it navigates to `/ien-session`.
- Given guided tours navigate to the session demo route, then they use `/ien-session`.
- Given DocuSign returns from an embedded window, then `/ien-session/docusign-return` handles the return.
- Given legacy `/quicksign/docusign-return` is used by an existing vendor redirect, then it still works or redirects safely.
- Given `robots.ts` excludes protected workflow routes, then `/ien-session` is excluded.

## Implementation Scope

- Update frontend references found by:

```bash
rg "quicksign|QuickSign|/quicksign" apps/web -n
```

- Expected files include:
  - `apps/web/features/document-review/components/approve-review-dialog.tsx`
  - `apps/web/features/document-review/components/document-review-card.tsx`
  - `apps/web/features/document-review/components/document-reviews-content.tsx`
  - `apps/web/features/appointments/components/enp-quicksign-sessions-content.tsx`
  - `apps/web/features/appointments/components/notarization-hub-content.tsx`
  - `apps/web/features/guided-tours/lib/ien-live-demo-bridge.ts`
  - `apps/web/features/guided-tours/components/ien-live-demo-orchestrator.tsx`
  - `apps/web/features/quicksign/api/use-quicksign-plotting.ts`
  - `apps/web/features/appointments/api/use-meeting-plotting.ts`
  - `apps/web/features/appointments/api/use-document-signing.ts`
  - `apps/web/features/appointments/lib/ensure-doconchain-plot-link.ts`
  - `apps/web/features/appointments/lib/open-doconchain-plot-window.ts`
  - `apps/web/app/robots.ts`
- Create `apps/web/app/(site)/ien-session/docusign-return/page.tsx`.
- Keep a compatibility page at `apps/web/app/(site)/quicksign/docusign-return/page.tsx` if backend return URLs may still point there.

## Out Of Scope

- Backend `buildDocusignReturnUrl` changes unless the frontend route is already in place and the ticket stays small.
- Renaming import symbols and files that are not user-facing.

## Tests

- Add tests around helper path checks if existing tests cover them.
- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
```

## Definition Of Done

- Frontend navigation uses `/ien-session`.
- Return path handling supports canonical and legacy paths.
- The ticket is committed separately from unrelated unstaged changes.

