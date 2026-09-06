# IEN-6 Verification And QuickSign Copy Cleanup

**Epic:** `IEN`
**Priority:** Medium

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

After route and flow changes, user-facing QuickSign copy may remain in the IEN path. The refactor needs regression coverage so future changes do not reintroduce the old route or standalone wizard.

## User Story

As the product team, we want automated coverage proving the IEN route, copy, exit behavior, and continue behavior stay aligned with the new flow.

## Acceptance Criteria

- Given `/ien-session` renders a valid IEN session, then tests assert the heading is `IEN Session`.
- Given `/ien-session` renders, then tests assert no `QuickSign` page heading or fixture wizard is visible.
- Given `/quicksign` is requested, then tests assert redirect behavior.
- Given `Exit` is clicked, then tests assert navigation to `/appointments`.
- Given `Continue to send links` is clicked when initiation is needed, then tests assert initiation happens before continuation.
- Given `rg "QuickSign|/quicksign" apps/web` is run, then remaining matches are either:
  - backend/API compatibility references;
  - non-user-facing internal names scheduled for a later rename;
  - legacy redirect compatibility.

## Implementation Scope

- Add focused tests for the route shell/content behavior.
- Add or update tests for `StepPlotFields`.
- Update remaining visible strings in `apps/web` that users can see in IEN session route.
- Document remaining intentional `quicksign` internal names in a short note in this ticket before marking done.

## Out Of Scope

- Renaming backend contracts.
- Renaming DB tables.
- Full end-to-end browser automation unless already available and cheap.

## Tests

- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
pnpm --filter @repo/web lint
```

## Definition Of Done

- Regression tests cover the new IEN session route and flow behavior.
- Remaining `QuickSign` or `/quicksign` references are intentional and documented.
- The ticket is committed separately from unrelated unstaged changes.

## Remaining Intentional `QuickSign` / `/quicksign` References

- `apps/web/app/(site)/quicksign/page.tsx` remains as the legacy redirect to `/ien-session`.
- `apps/web/app/(site)/quicksign/docusign-return/page.tsx` and `/quicksign/docusign-return` matcher tests remain for vendor callback compatibility.
- `apps/web/features/quicksign/**` keeps internal component, hook, storage, and API names until backend contracts, DB tables, and generated client names are renamed together.
- `/v1/quicksign/**` URL builders remain backend API compatibility references.
- Secretary, messages, signed-documents, fixtures, and mock scenario labels still use QuickSign where they refer to the existing backend project kind or operational category, not the `/ien-session` ENP flow.
- `apps/web/features/appointments/components/ien-sign-route-entry.tsx` has an unrelated unstaged user change in this worktree and was intentionally not edited or staged for this ticket.

## Validation Notes

- `pnpm --filter @repo/web typecheck` passed.
- Targeted route/flow tests passed.
- `pnpm --filter @repo/web test` passed with 124 files and 458 tests.
- `pnpm --filter @repo/web lint` failed outside this ticket's changes: the default run OOMed, and the higher-heap rerun reported existing project-service parse errors for many test files plus unrelated pre-existing lint errors.
