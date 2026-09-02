# IEN-3 Merge Initiate Signing Into Continue

**Epic:** `IEN`
**Priority:** High

## Commit Hygiene

- Before starting, run `git status --short`.
- Preserve unrelated unstaged changes.
- Stage only files changed for this ticket.
- Commit this ticket separately when verified.
- Do not include work from another ticket in this commit.

## Problem / Context

The IEN plot screen currently has an `Initiate Signing Process` action and a separate `Continue to send links` action. Initiating automatically prepares the signing project and leaves the user on the plotting path, making the separate stepper state confusing.

## User Story

As an ENP, I want one primary action after plotting fields so that I can continue to sending links without understanding a separate initiate step.

## Acceptance Criteria

- Given the signing project is not ready, when the ENP clicks `Continue to send links`, then the app initiates or prepares the signing project first.
- Given initiation succeeds and plot fields are complete, when the ENP clicks `Continue to send links`, then the app proceeds to send links/create the IEN appointment.
- Given initiation fails, then the page shows the existing mutation error and does not proceed.
- Given plot fields are not complete, then `Continue to send links` remains disabled or shows a clear blocking message.
- Given live IEN mode, then no standalone `Initiate Signing Process` button is shown in the main flow.

## Implementation Scope

- Update `apps/web/features/quicksign/components/step-plot-fields.tsx`.
- Replace the visible initiate button area with passive readiness messaging.
- Add a handler such as `handleContinueToSendLinks`.
- Handler behavior:
  - if `needsInitiate`, call the current initiation function;
  - invalidate project/review queries;
  - wait for project readiness or use the mutation result when available;
  - if `plotCompletedAt` is true, call `onContinue`;
  - otherwise leave the ENP on the plot panel.
- For multi-document review, keep document-level plotting/sending in `IenReviewDocumentsPanel`, but remove duplicate top-level initiation CTA.

## Out Of Scope

- Backend endpoint changes.
- DocOnChain plotting behavior changes.
- Redesigning `IenReviewDocumentsPanel`.

## Tests

- Add/update `StepPlotFields` tests for:
  - no visible `Initiate Signing Process` button in live IEN session mode;
  - `Continue to send links` calls prepare/initiate when project is not ready;
  - failed prepare/initiate shows an error toast or alert;
  - completed plot and ready project calls `onContinue`.
- Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web test
```

## Definition Of Done

- IEN live flow has one primary continue action.
- Signing-project preparation is handled behind `Continue to send links`.
- The ticket is committed separately from unrelated unstaged changes.

