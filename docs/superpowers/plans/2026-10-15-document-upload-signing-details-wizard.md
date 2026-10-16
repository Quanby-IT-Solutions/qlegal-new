# Document Upload Signing Details Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the crowded document-upload metadata form with a guided stepper that captures signing mode, signer structure, pre-signed details when applicable, and notarization/scheduling information without asking live-signing users for values that do not exist yet.

**Architecture:** Keep the upload operation and document conversion behavior intact, but introduce a reusable wizard state/model for upload metadata. The wizard will branch on `pre_signed` versus `live`: pre-signed flows collect historical signing facts, while live flows show those facts as “Captured during signing” and collect them later from the signing/session workflow. Persist the completed metadata through the existing QuickSign/session and appointment upload contracts rather than relying on UI-only state.

**Tech Stack:** Next.js App Router, React, TypeScript, shadcn/ui, TanStack Query/oRPC, shared Zod contracts, NestJS, Drizzle.

**Spec:** This plan implements the client-upload requirements provided in the conversation on 2026-10-15.

## Global Constraints

- Do not require document signing date or signing location during live-signing upload.
- Do require document signing date and signing location for pre-signed upload before submission.
- Keep “document signed” timestamp separate from “notarization appointment” date/time.
- Support individual and multiple-party pre-signed details, with one detail record per party.
- Preserve existing PDF conversion, upload validation, retry, and saved-session recovery behavior.
- Do not apply database migrations or run database commands on branch `r/attestation` without an approved branch/database target.

## Review Focus

- Switching from pre-signed to live must clear or quarantine historical signing details so stale values are never recorded as live facts. Test in Task 2.
- Switching from live to pre-signed must block continuation until required historical date/location/name fields are complete. Test in Task 2.
- Multiple-party records must preserve order and names across back/next, reload, and submission. Test in Task 2.
- The appointment/notarization date must not be reused as the document-signing date. Test in Task 3.
- Upload retries and session restoration must retain metadata without retaining an unusable `File` object. Test in Task 4.

---

### Task 1: Define the upload metadata contract and domain model

**Files:**
- Modify: `packages/contracts/src/modules/v1/quicksign/quicksign.schema.ts` or the existing contract file that owns QuickSign upload/project creation inputs.
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.schema.ts` or the existing appointment document-upload input schema.
- Modify: `packages/contracts/src/index.ts` only if the new schemas/types are public exports.
- Modify: `apps/web/features/quicksign/lib/fixtures.ts` to co-locate the client wizard state with existing QuickSign state.
- Test: contract schema tests next to the owning schema.

**Interfaces:**
- Add `DocumentSigningMode = "live" | "pre_signed"` if an equivalent shared type is not already available.
- Add `DocumentSigningPartyDetail` with `partyIndex`, `name`, `signedAt`, and `signedLocation`.
- Add `DocumentSigningDetails` with `mode`, `partyStructure: "individual" | "multiple"`, and `parties`.
- Keep `signedAt` and `signedLocation` nullable/absent for live mode; require them in pre-signed mode through validation/refinement.
- Add `purposeOfNotarization`, `documentType`, and `scheduledNotarizationAt` to the appropriate request payload if those values are not already represented by existing fields.

- [ ] **Step 1: Write schema tests** for valid live individual, valid live multiple, valid pre-signed individual, valid pre-signed multiple, and invalid incomplete pre-signed records.
- [ ] **Step 2: Run the contract tests** and confirm the new invalid cases fail for the intended validation reason.
- [ ] **Step 3: Implement the schemas and inferred types** with a refinement that only requires signing facts for `pre_signed`.
- [ ] **Step 4: Extend QuickSign/session state** with serializable metadata defaults and migration-safe restoration defaults.
- [ ] **Step 5: Run contracts build and tests.**
- [ ] **Step 6: Commit:** `feat(upload): define signing details contract`.

---

### Task 2: Build the conditional signing-details step

**Files:**
- Create: `apps/web/features/quicksign/components/document-signing-details-step.tsx`.
- Create: `apps/web/features/quicksign/lib/document-signing-details.ts` for pure validation, party-row creation, and mode-switch behavior.
- Test: `apps/web/features/quicksign/lib/document-signing-details.test.ts`.
- Test: `apps/web/features/quicksign/components/document-signing-details-step.test.tsx`.

**Interfaces:**
- Component props: `value: DocumentSigningDetails`, `onChange`, `disabled`, and `onValidityChange`.
- Pure helpers: `createEmptyParty(index)`, `normalizeSigningDetails(value)`, `validateSigningDetails(value)`, and `switchSigningMode(value, mode)`.

- [ ] **Step 1: Write pure helper tests** covering mode switching, individual/multiple transitions, row ordering, and required-field validation.
- [ ] **Step 2: Write component tests** asserting that live mode displays “Captured during signing” and does not render required date/location inputs, while pre-signed mode renders required fields.
- [ ] **Step 3: Implement the mode selector** with labels exactly “For signing” and “Pre-signed”.
- [ ] **Step 4: Implement individual and multiple-party selectors.** Multiple mode must allow adding/removing party rows and must preserve party order.
- [ ] **Step 5: Implement conditional fields:**
  - Pre-signed individual: Date document was signed, Location of party when signed, Name of signatory.
  - Pre-signed multiple: one repeated group per party with Date document was signed, Location of parties when signed, and Name of party.
  - Live individual/multiple: read-only explanatory state that these values will be captured during signing.
- [ ] **Step 6: Run the focused tests** and confirm the step exposes a single actionable validation error per incomplete row.
- [ ] **Step 7: Commit:** `feat(upload): add conditional signing details step`.

---

### Task 3: Add the notarization-details step

**Files:**
- Create: `apps/web/features/quicksign/components/notarization-request-details-step.tsx`.
- Create: `apps/web/features/quicksign/lib/notarization-request-details.ts`.
- Modify: `apps/web/features/quicksign/components/step-create-meeting.tsx` to reuse existing date/time controls where appropriate.
- Test: focused component and pure helper tests.

**Interfaces:**
- Fields: `purposeOfNotarization`, `documentType`, and `scheduledNotarizationAt`.
- `scheduledNotarizationAt` is the appointment/notarization time and must never populate `signedAt`.

- [ ] **Step 1: Write tests** proving purpose and document type are required, and scheduled notarization time remains distinct from document signing facts.
- [ ] **Step 2: Implement the details step** using existing document instrument options and date-time picker components.
- [ ] **Step 3: Add a concise review summary** showing signing mode, party structure, document type, purpose, and notarization schedule.
- [ ] **Step 4: Run focused tests and typecheck.**
- [ ] **Step 5: Commit:** `feat(upload): add notarization request details step`.

---

### Task 4: Convert the upload flow into a stepper

**Files:**
- Modify: `apps/web/features/quicksign/components/quicksign-content.tsx` to add the stepper sequence and validation gates.
- Modify: `apps/web/features/quicksign/components/step-upload.tsx` to make it the document-only step.
- Modify: `apps/web/features/quicksign/lib/quicksign-session.ts` to persist the new serializable metadata.
- Modify: `apps/web/features/quicksign/lib/fixtures.ts` and wizard-step definitions as needed.
- Test: `apps/web/features/quicksign/components/quicksign-content.test.tsx` or the existing wizard tests.

**Stepper sequence:**

1. Upload document
2. Choose signing mode and party structure
3. Enter signing details when pre-signed, or review “captured during signing” fields when live
4. Enter purpose, document type, and notarization date/time
5. Review and submit

- [ ] **Step 1: Write navigation tests** for next/back, disabled next buttons, direct step navigation restrictions, and final review data.
- [ ] **Step 2: Wire upload state into the new components** without changing file conversion behavior.
- [ ] **Step 3: Add a compact stepper header** with completed/current/upcoming states and mobile-friendly labels.
- [ ] **Step 4: Add a final review step** that clearly separates “Document signing facts” from “Notarization appointment details.”
- [ ] **Step 5: Persist metadata in session storage** while excluding the binary `File`; restore safe defaults when reopening a session.
- [ ] **Step 6: Preserve retry/recreate behavior** so a failed project creation can reuse the uploaded document and metadata without asking the user to re-enter everything.
- [ ] **Step 7: Run the QuickSign wizard tests and web typecheck.**
- [ ] **Step 8: Commit:** `feat(upload): add document upload stepper`.

---

### Task 5: Support the existing appointment upload modal

**Files:**
- Modify: `apps/web/features/appointments/components/meeting/upload-document-modal.tsx`.
- Modify: its parent upload handlers and API payload types.
- Test: `apps/web/features/appointments/components/meeting/upload-document-modal.test.tsx`.

- [ ] **Step 1: Write tests** for live versus pre-signed conditional fields, individual versus multiple parties, and submit blocking.
- [ ] **Step 2: Embed the shared signing-details and request-details steps** in a compact modal wizard, or route the modal into the same wizard component if the parent can support it.
- [ ] **Step 3: Keep consultation uploads on the existing short path**; do not expose notarization-specific fields for consultations.
- [ ] **Step 4: Map the wizard payload into the existing appointment upload mutation** and preserve fee/document instrument behavior.
- [ ] **Step 5: Run focused appointment upload tests and web typecheck.**
- [ ] **Step 6: Commit:** `feat(upload): add signing details to appointment uploads`.

---

### Task 6: Capture live signing facts during the actual signing flow

**Files:**
- Modify: the existing live signing/session component that records signer completion, likely `apps/web/features/appointments/components/appointment-meeting-content.tsx` and/or the QuickSign signing preparation component.
- Modify: relevant backend contracts/controllers/services for recording actual `signedAt` and signed location.
- Test: backend service tests and live signing component tests.

- [ ] **Step 1: Write tests** proving live completion creates signing facts from the actual event, not from upload metadata.
- [ ] **Step 2: Capture the authoritative signing timestamp** at the server-side signing/confirmation event.
- [ ] **Step 3: Capture location according to the existing location-verification model**; distinguish verified location from a user-entered declaration in the stored shape.
- [ ] **Step 4: Resolve party names from verified signer identity** rather than trusting upload text when an assigned signer exists.
- [ ] **Step 5: Keep pre-signed facts immutable after submission** unless an explicit correction workflow exists.
- [ ] **Step 6: Run backend targeted tests and document any pre-existing repository-wide typecheck failures.**
- [ ] **Step 7: Commit:** `feat(signing): capture live document signing facts`.

---

### Task 7: End-to-end verification and UX review

**Files:**
- Modify: relevant test fixtures and copy only where needed.
- Test: QuickSign and appointment upload flows.

- [ ] **Step 1: Verify the four core paths:** live individual, live multiple, pre-signed individual, and pre-signed multiple.
- [ ] **Step 2: Verify reload/retry behavior** after each step and after project creation failure.
- [ ] **Step 3: Verify the review summary** clearly separates document-signing facts from notarization scheduling.
- [ ] **Step 4: Verify keyboard navigation, focus retention, mobile layout, and accessible labels for repeated party rows.**
- [ ] **Step 5: Run contracts tests/build, focused web tests, web typecheck, and `git diff --check`.**
- [ ] **Step 6: Commit any final fixes separately.**

