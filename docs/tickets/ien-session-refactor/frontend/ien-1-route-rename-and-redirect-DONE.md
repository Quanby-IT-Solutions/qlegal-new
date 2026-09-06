# IEN-1 Route Rename And Redirect

**Epic:** `IEN`
**Priority:** Blocking

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

IEN session entry currently navigates users to `/quicksign`. The public route and page metadata still say QuickSign even when the user is performing an in-person electronic notarization session.

## User Story

As an ENP, I want the IEN session flow to open at `/ien-session` so that the route matches the notarization workflow I am performing.

## Acceptance Criteria

- Given an ENP opens `/ien-session`, when the page loads, then the existing IEN session body renders.
- Given an ENP opens `/quicksign`, when the page loads, then the app redirects to `/ien-session`.
- Given page metadata is rendered for the canonical route, then the title uses `IEN Session`.
- Given existing `/quicksign/docusign-return` traffic, then it remains compatible until IEN-5 updates canonical return paths.

## Implementation Scope

- Create `apps/web/app/(site)/ien-session/page.tsx`.
- Reuse the existing page shell initially.
- Change page metadata title to `IEN Session`.
- Replace `apps/web/app/(site)/quicksign/page.tsx` with a redirect to `/ien-session`.
- Keep `/quicksign/docusign-return` in place for this ticket; canonical return URL changes happen in IEN-5.

## Out Of Scope

- Renaming the `features/quicksign` directory.
- Updating every navigation call site.
- Changing backend routes or oRPC namespaces.
- Removing standalone QuickSign behavior.

## Tests

- Add or update a route/page test if an existing pattern exists for redirects.
- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
```

## Definition Of Done

- `/ien-session` exists.
- `/quicksign` redirects to `/ien-session`.
- The ticket is committed separately from unrelated unstaged changes.

