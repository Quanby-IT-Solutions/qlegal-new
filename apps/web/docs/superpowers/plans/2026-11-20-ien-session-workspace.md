# IEN Session Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the IEN session page as a full-width four-stage workspace, move ENP attestation into location verification, and show the client when the ENP is next to sign.

**Architecture:** Keep the existing IEN data flow and API hooks. Add stage selection to the existing document stepper and render the current signer, plotting, parties, and seal actions within their stage. Derive the appointment waiting message from attachment signer statuses.

**Tech Stack:** Next.js 16 App Router, React, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query, existing oRPC hooks.

**Spec:** `docs/superpowers/specs/2026-11-20-ien-session-workspace-design.md`

## Global Constraints

- Use `pnpm` for package management and scripts.
- Keep business logic in `features/`; keep route files thin.
- Do not create application barrel files or type-only files.
- Preserve standalone QuickSign behavior.
- Surface the existing ENB signing route from pre-signed principal `/ien-sign` only when ENB signing is active.
- Keep the existing appointment/QChat ENB entry points and server gates.
- Preserve current appointment, signer, location, attestation, plotting, and PDF actions.
- Do not change backend contracts or API semantics.

## Review Focus

- IEN and standalone QuickSign modes share `QuickSignContent`; ensure only the IEN outer two-step indicator is removed.
- Multi-document sessions need one full-width card per document without a nested 75vh scroll region.
- Revisited stages must not bypass signer, plot, location, party, or seal prerequisites.
- ENP attestation must remain once per session across multiple documents and reloads.
- Client ENP-turn copy must wait for every required non-ENP signer across every live IEN attachment; missing status data must keep the existing guidance.

---

### Task 1: Full-width four-stage IEN document workspace

**Files:**
- Modify: `features/quicksign/components/quicksign-content.tsx`
- Modify: `features/quicksign/components/ien-review-documents-panel.tsx`
- Modify: `features/quicksign/components/ien-review-document-card.tsx`
- Modify: `features/quicksign/components/ien-session-stepper.tsx`
- Modify: `features/quicksign/lib/quicksign-page-mode.ts`
- Test: `features/quicksign/lib/quicksign-page-mode.test.ts`
- Create: `features/quicksign/components/ien-session-stepper.test.tsx`
- Create: `features/quicksign/components/ien-review-documents-panel.test.tsx`

**Interfaces:**
- Keep `resolveIenDocumentSteps` as the source of completion and lock state.
- Add a selected-stage callback to `IenSessionStepper`; allow selection only for completed/current stages.
- Keep all existing signer, schedule, plotting, prepare/send, participant status, ENP signing, ENB, and PDF handlers wired to their existing hooks.

- [x] Add `showWizardProgress` to `resolveQuickSignPageMode` and assert it is false for IEN mode and true for standalone mode.
- [x] Add `IenSessionStepper` assertions for all four labels, completed/current stage selection, and disabled future stages.
- [x] Add `IenReviewDocumentsPanel` coverage that multiple documents render in a single full-width list without a nested viewport-height scroll container.
- [x] Hide the two-step `Wizard progress` navigation only when the page is in IEN mode.
- [x] Remove the single-document `max-w-xl` cap and `max-h`/overflow wrapper from the IEN document panel; use a single responsive column for documents.
- [x] Render a prominent four-stepper and stage-specific panel: signer/schedule actions in Witnesses, field actions in Plot fields, prepare/send/status in Parties sign, and seal/ENB/PDF actions in ENP seal.
- [x] Keep prior stages revisitable and keep forward stages locked until their existing prerequisites are satisfied.
- [x] Keep existing page-level Exit and Done controls available after the stage panels.
- [x] Run the focused IEN page-mode, stepper, document-panel, and ENP prerequisite tests; inspect the diff for preserved actions.
- [x] Commit as `feat: redesign IEN session workspace` (`22d38fb4b`).

### Task 2: ENP attestation in location verification

**Files:**
- Modify: `features/quicksign/components/enp-location-anchor-card.tsx`
- Modify: `features/quicksign/components/ien-review-document-card.tsx`
- Modify: `features/quicksign/components/ien-enp-signing-dialog.tsx`
- Test: `features/quicksign/components/ien-enp-signing-dialog.test.tsx`
- Test: `features/quicksign/lib/ien-enp-signing-steps.test.ts`
- Create: `features/quicksign/components/enp-location-anchor-card.test.tsx`

**Interfaces:**
- Pass the current appointment/document id, notarization type, and signer count into the ENP location card.
- Use the existing list/preview/record appointment IEN attestation hooks.
- Keep signing assent in the seal ceremony; remove only the notarial certification prompt from that ceremony.

- [x] Extend `enpCertificationRequired` coverage to assert that session attestation satisfies later documents and that a still-loading attestation list stays locked.
- [x] Add location-card coverage that ENP must acknowledge the certification before location verification can complete and that recorded certification is shown as complete.
- [x] Add the editable ENP attestation prompt and record action to the location verification card.
- [x] Require the attestation and location prerequisites before the live flow sends links or the pre-signed flow opens ENP seal.
- [x] Remove duplicate attestation capture from the seal ceremony while preserving its signing terms and presence behavior.
- [x] Run the focused location, prerequisite, seal-dialog, and mobile regression tests; verify multiple documents reuse the same session attestation.
- [x] Commit as `feat: collect ENP attestation during location verification` (`dc66bac9d`), with separate compatibility fix `3a0994acf` preserving the shared hybrid anchor flow.

### Task 3: Client sees that the ENP is next

**Files:**
- Modify: `features/appointments/components/appointment-detail-page-content.tsx`
- Modify: `features/appointments/components/appointment-status-summary.tsx`
- Modify: `features/appointments/lib/appointment-lifecycle.ts`
- Modify: `features/session-flow/lib/next-step-guidance.ts`
- Create: `features/appointments/lib/ien-client-signing-turn.ts`
- Test: `features/appointments/components/appointment-detail-page-content.test.tsx`
- Test: `features/appointments/lib/appointment-lifecycle.test.ts`
- Test: `features/session-flow/lib/next-step-guidance.test.ts`
- Create: `features/appointments/lib/ien-client-signing-turn.test.ts`

**Interfaces:**
- Use appointment attachments and per-document signer status queries already used elsewhere in the app.
- Extend the client next-step input with an optional verified IEN-turn state; preserve existing behavior when unknown.

- [x] Add `clientAppointmentNextStep` coverage for a verified ENP turn and for current guidance when the turn is false or unknown.
- [x] Add `resolveIenClientSigningTurn` coverage for all parties signed/ENP pending, one pending party, one incomplete document in a multi-document session, pre-signed documents, missing signer data, an unlinked invite, and the assigned client principal.
- [x] Add appointment page coverage that shows the ENP waiting state only after all required non-ENP signers are complete across attachments; suppress the lobby join instruction during that verified turn.
- [x] Update the appointment status summary in that verified ENP-turn state to say the client has signed and the ENP is next to sign and seal; preserve its existing copy in other states.
- [x] Query attachment signer status only for the assigned client on active live IEN appointments.
- [x] Show a waiting banner naming the ENP's next action only when every required non-ENP signer is complete across all relevant documents.
- [x] Keep Join session and ENB actions in the states where they remain the correct next step.
- [x] Run the focused next-step, appointment detail, lifecycle, and ENP-turn tests.
- [x] Commit as `feat: show ENP signing turn on appointment details` (`544cd2cc9`), with separate verified-client follow-up fix `6a885a08d`.

### Task 4: Pre-signed client can open ENB signing from IEN sign

**Files:**
- Modify: `features/appointments/components/ien-sign-route-entry.tsx`
- Test: `features/appointments/components/ien-sign-route-entry.test.tsx`

**Interfaces:**
- Reuse the appointment query's `enbSigningStatus` and navigate to `/appointments/:id/enb-sign`.
- Show the action only for a pre-signed principal after ENB signing is active; do not duplicate the ENB signing implementation or bypass its route guards.

- [x] Add coverage that the ENB action is hidden before ENP sealing, visible for an attested pre-signed principal when ENB status is active, and absent for other roles/signing modes.
- [x] Keep the attestation completion message and existing return action; add the ENB action when the server status opens it.
- [x] Refresh appointment ENB status while the attested pre-signed page remains open so the action appears when enabled.
- [x] Run `pnpm exec vitest run features/appointments/components/ien-sign-route-entry.test.tsx`.
- [x] Commit as `feat: expose ENB action on pre-signed IEN page` (`a9afdc8dd`).
