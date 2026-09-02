# IEN-4 Exit To Appointments

**Epic:** `IEN`
**Priority:** High

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

Clicking `Exit` currently resets state and can expose the old QuickSign wizard. In IEN session mode, Exit should return the ENP to appointments.

## User Story

As an ENP, I want Exit to take me back to appointments so I can continue managing sessions without seeing the obsolete QuickSign setup page.

## Acceptance Criteria

- Given an ENP is in `/ien-session`, when they click `Exit`, then session/bootstrap storage is cleared.
- Given Exit is clicked, then the app navigates to `/appointments`.
- Given Exit is clicked, then the old QuickSign wizard is not shown.
- Given standalone legacy `/quicksign` redirect exists, then Exit still uses `/appointments`, not `/quicksign`.

## Implementation Scope

- Add an IEN-specific exit handler in the IEN session shell/content.
- Clear:
  - persisted quicksign session storage;
  - document review quicksign bootstrap storage;
  - any IEN review initiated storage if it is scoped to the active review.
- Use `router.push("/appointments")`.
- Wire `StepPlotFields` and `StepCreateMeeting` `onStartAnother`/`onExit` props to the IEN exit handler in IEN mode.

## Out Of Scope

- Changing appointment list behavior.
- Deleting persisted database projects.
- Cancelling active signing projects.

## Tests

- Add a test that clicks Exit in IEN mode and asserts `router.push("/appointments")`.
- Assert storage clear helpers are called or session storage keys are removed.
- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
```

## Definition Of Done

- Exit returns to `/appointments`.
- Exit never displays the old standalone QuickSign page.
- The ticket is committed separately from unrelated unstaged changes.

