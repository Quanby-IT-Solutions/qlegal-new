# IEN-2 IEN-Only Entry And Copy

**Epic:** `IEN`
**Priority:** Blocking

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

When the IEN session is exited or no valid session bootstrap exists, the UI can show the old standalone QuickSign wizard with `Fixture`, `Assign Signer`, `Select Types`, `Upload Document`, and `Create Meeting`. That flow should not be available from the IEN session route.

## User Story

As an ENP, I want `/ien-session` to show only the active IEN session or return me to appointments, so I never land on the old QuickSign setup wizard.

## Acceptance Criteria

- Given `/ien-session` has a valid IEN bootstrap or resumable IEN project, then it renders the IEN session UI.
- Given `/ien-session` has no valid IEN bootstrap or resumable IEN project, then it redirects to `/appointments`.
- Given the IEN session page renders, then visible title is `IEN Session`.
- Given the IEN session page renders, then it does not show `QuickSign`, `Fixture`, `Failure Scenario`, `Assign Signer`, `Select Types`, `Upload Document`, or `Create Meeting` as standalone wizard chrome.

## Implementation Scope

- Split `QuickSignContent` behavior into an IEN session mode for `/ien-session`.
- Add a prop such as `mode="ien-session"` to the shell/content instead of relying only on restored state.
- In IEN session mode:
  - allow review bootstrap and pending IEN session resume;
  - redirect to `/appointments` when no valid IEN state exists after restore;
  - hide fixture controls and standalone wizard controls unconditionally.
- Rename visible strings:
  - `QuickSign` -> `IEN Session`
  - `Quickly sign and send documents for e-signature.` -> `Performing in-person electronic notarization with the principal.`
  - `Restoring your QuickSign session…` -> `Restoring your IEN session…`

## Out Of Scope

- Directory rename from `features/quicksign` to `features/ien-session`.
- Backend/API/database renames.
- Merging initiation into continue; that is IEN-3.

## Tests

- Add a component test for IEN session mode with no bootstrap asserting redirect to `/appointments`.
- Add a component test for IEN session mode with bootstrap asserting IEN copy and no fixture wizard.
- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
```

## Definition Of Done

- `/ien-session` cannot fall back to the old standalone QuickSign wizard.
- IEN session visible copy is IEN-specific.
- The ticket is committed separately from unrelated unstaged changes.

