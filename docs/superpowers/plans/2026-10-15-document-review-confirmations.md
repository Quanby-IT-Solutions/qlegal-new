# Document Review Confirmation and IEN Plotting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add reviewer confirmation for document type, signing status, and schedule negotiation to ENP/secretary quotes, then expose authorized secretary plotting for eligible IEN reviews.

**Architecture:** Keep client proposals separate from reviewer-authoritative quote values. Extend the shared contracts and document-review persistence model, validate all reviewer decisions in the backend, and reuse the existing ENP quote dialog, secretary authorization helpers, and QuickSign plotting flow. Client quote acceptance will display the original proposal beside the confirmed values without allowing the client to edit reviewer decisions.

**Tech Stack:** TypeScript, Zod, NestJS, oRPC contracts, Drizzle/Postgres, Next.js App Router, React, TanStack Query, shadcn UI, Vitest/Jest.

**Spec:** `docs/superpowers/specs/2026-10-15-document-review-confirmations-design.md`

## Global Constraints

- Preserve the client’s original document type, signing status, and proposed time for comparison/audit.
- Reviewer confirmation is required before a new quote can be sent.
- A rejected client time requires a valid reviewer-proposed alternative.
- ENPs and authorized secretaries must share the same confirmation behavior.
- IEN secretary plotting must reuse existing QuickSign plotting and authorization logic.
- Do not run database commands on this branch until the branch is paired with an approved MT database target and the required guarded commands are available.
- Keep legacy requests readable; new quote submissions enforce the new confirmation fields.

## Review Focus

- A reviewer changes a selection after checking its confirmation box: the checkbox must reset and block submission until re-confirmed. Test in Task 4.
- A client has no proposed time: quote submission must not require a counterproposal. Test in Task 3.
- A reviewer rejects a client time without entering an alternative: backend and UI must reject the quote. Test in Tasks 3 and 4.
- A secretary belongs to another ENP or lacks acting permission: confirmation and plotting must return forbidden. Test in Task 5.
- An IEN project is not yet eligible or has already been plotted: the secretary must not receive an invalid plotting action or duplicate plot operation. Test in Task 6.

---

### Task 1: Define reviewer confirmation contracts and database fields

**Files:**
- Modify: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.ts`
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.schema.ts` if quote-line confirmation types are shared there
- Modify: `packages/contracts/src/index.ts` only if new public exports are needed
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<timestamp>_document_review_reviewer_confirmations/migration.sql`
- Test: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.test.ts`

**Interfaces:**
- Produce a quote-line reviewer decision shape containing authoritative document type, optional ENP catalog ID, signing mode, and explicit document-type/signing-status confirmation booleans.
- Produce request-level schedule decision fields containing client proposed time, accepted/rejected state, and optional reviewer counterproposal.
- Persist fields on the existing review request/file records rather than UI-only state.

- [ ] **Step 1: Write failing contract tests** for accepted client time, counterproposal-required validation, missing document-type confirmation, and missing signing-status confirmation.
- [ ] **Step 2: Run the contract tests** and verify they fail for the missing fields/validation.
- [ ] **Step 3: Add Zod schemas and inferred types** with exact enum values and cross-field refinements from the design spec.
- [ ] **Step 4: Add Drizzle columns** to `document_review_requests` and `document_review_request_files`, preserving nullable/default behavior for legacy rows.
- [ ] **Step 5: Generate the migration** using the project’s guarded tenant workflow; review the SQL without applying it until the branch has an approved database target.
- [ ] **Step 6: Run contract tests and package typecheck** and verify all pass.
- [ ] **Step 7: Commit** with `feat(contracts): add document review confirmation fields`.

### Task 2: Preserve and expose client proposals in document-review payloads

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts`
- Modify: `apps/backend/src/modules/v1/document-review-requests/lib/quote-proposed-slots.ts` if schedule normalization needs a shared extension
- Modify: `apps/web/features/document-review/api/document-review.hooks.ts` only if client/quote response types need explicit fields
- Test: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.spec.ts`
- Test: `apps/backend/src/modules/v1/document-review-requests/lib/quote-proposed-slots.spec.ts`

**Interfaces:**
- `create` responses retain client document type, signing status, and proposed slots.
- Review request detail/list responses expose both client proposal values and reviewer-confirmed values.
- Existing request rows with null confirmation metadata remain readable.

- [ ] **Step 1: Add failing service tests** proving client file document types and proposed slots survive request creation and are returned separately from reviewer values.
- [ ] **Step 2: Run the focused backend tests** and verify failure.
- [ ] **Step 3: Update request creation/detail/list projections** to include the new confirmation fields without overwriting client proposals.
- [ ] **Step 4: Extend schedule normalization helpers** to represent accepted client time versus reviewer counterproposal.
- [ ] **Step 5: Run focused backend tests and contracts build** and verify pass.
- [ ] **Step 6: Commit** with `feat(document-review): expose client and reviewer proposals`.

### Task 3: Enforce ENP and secretary reviewer decisions in the backend

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts`
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.controller.ts` only if route metadata/serialization requires it
- Reuse: `apps/backend/src/modules/v1/secretary/lib/secretary-can-act-for-enp.ts`
- Test: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.spec.ts`
- Test: `apps/backend/src/modules/v1/document-review-requests/lib/secretary-review-confirmations.spec.ts`

**Interfaces:**
- Quote submission accepts the reviewer decision fields defined in Task 1.
- The service authorizes either the assigned ENP or `secretaryCanActForEnp(ctx.userId, enpId)`.
- The service rejects unconfirmed document type/signing status and invalid schedule decisions before writes or notifications.

- [ ] **Step 1: Write failing tests** for ENP success, authorized secretary success, unauthorized secretary rejection, changed selection requiring reconfirmation, and rejected-time-without-counterproposal rejection.
- [ ] **Step 2: Run focused backend tests** and verify failure.
- [ ] **Step 3: Implement authorization and cross-field validation** at the service boundary, not only in the UI.
- [ ] **Step 4: Persist authoritative quote values** to the existing review file/request rows and continue existing quote notification/payment behavior.
- [ ] **Step 5: Add audit-safe handling** so client proposals remain unchanged and reviewer decisions are returned in subsequent reads.
- [ ] **Step 6: Run the focused backend suite** and verify pass.
- [ ] **Step 7: Commit** with `feat(document-review): enforce reviewer quote confirmations`.

### Task 4: Rebuild the ENP Send Quote confirmation workflow

**Files:**
- Modify: `apps/web/features/document-review/components/send-review-quote-dialog.tsx`
- Create: `apps/web/features/document-review/components/reviewer-confirmation-fields.tsx` if shared controls reduce dialog complexity
- Create: `apps/web/features/document-review/lib/reviewer-confirmation-state.ts`
- Test: `apps/web/features/document-review/components/send-review-quote-dialog.test.tsx`
- Test: `apps/web/features/document-review/lib/reviewer-confirmation-state.test.ts`

**Interfaces:**
- The dialog initializes reviewer selections from the client’s proposed values.
- A document-type confirmation checkbox is required for every quoted document.
- A signing-status confirmation checkbox is required for every quoted document and resets after changing the status.
- Schedule controls expose client time, “accept client time,” and “propose another time”; counterproposal is required only when rejecting a client time.

- [ ] **Step 1: Write failing UI tests** for initial values, checkbox reset after changes, disabled submit state, accepted client time, and alternative time submission.
- [ ] **Step 2: Run the focused UI tests** and verify failure.
- [ ] **Step 3: Implement reviewer state and controls** while keeping fees, notarial act, signer slots, and eDST behavior intact.
- [ ] **Step 4: Submit the new contract payload** and remove any duplicate client document-type assumptions from the dialog.
- [ ] **Step 5: Run focused UI tests and typecheck** and verify pass.
- [ ] **Step 6: Commit** with `feat(web): add quote reviewer confirmations`.

### Task 5: Give secretaries confirmation parity

**Files:**
- Modify: `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Modify: `apps/web/features/secretary/api/secretary.hooks.ts`
- Modify: `apps/web/features/document-review/components/send-review-quote-dialog.tsx` or its shared confirmation component
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts` only if secretary request payloads omit required review fields
- Test: `apps/web/features/secretary/components/secretary-requests-content.test.tsx`
- Test: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`

**Interfaces:**
- Secretary views open the same quote confirmation dialog/payload for requests they may act on behalf of.
- Backend authorization remains based on the existing ENP-secretary relationship, not a client-provided ENP ID.

- [ ] **Step 1: Write failing secretary UI/backend tests** for confirmation parity and unauthorized access.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Wire secretary request rows to the shared confirmation workflow** and add “on behalf of [ENP]” context copy.
- [ ] **Step 4: Verify the server uses the acting-secretary authorization helper for every write path.**
- [ ] **Step 5: Run focused secretary and document-review tests** and verify pass.
- [ ] **Step 6: Commit** with `feat(secretary): confirm document review quotes for enps`.

### Task 6: Enable authorized secretary IEN signature plotting

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts` or the existing QuickSign plotting service boundary
- Modify: `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Reuse: `apps/web/features/document-review/lib/launch-review-quicksign.ts`
- Reuse: existing QuickSign plotting components/routes and `secretaryCanActForEnp`
- Test: `apps/backend/src/modules/v1/document-review-requests/lib/secretary-ien-plotting.spec.ts`
- Test: `apps/web/features/secretary/components/secretary-requests-content.test.tsx`

**Interfaces:**
- Authorized secretary plotting uses the same eligibility checks as ENP plotting: IEN path, active eligible QuickSign project, not already plotted, and correct review ownership.
- The plotting action returns the existing QuickSign handoff/bootstrap data and persists through existing project state.

- [ ] **Step 1: Write failing authorization and eligibility tests** for ENP, authorized secretary, unauthorized secretary, non-IEN, already-plotted, and unavailable-project cases.
- [ ] **Step 2: Run focused tests** and verify failure.
- [ ] **Step 3: Extract or reuse the existing plotting authorization boundary** without duplicating signature-placement logic.
- [ ] **Step 4: Add the secretary plotting action and UI state** with loading, error, and completed states.
- [ ] **Step 5: Run focused backend/web tests** and verify pass.
- [ ] **Step 6: Commit** with `feat(secretary): allow authorized ien plotting`.

### Task 7: Show authoritative confirmations to clients

**Files:**
- Modify: `apps/web/features/document-review/components/document-review-quote-dialog.tsx`
- Modify: `apps/web/features/document-review/components/quote-line-session-details.tsx` if the line detail needs confirmed metadata
- Modify: `apps/web/features/document-review/components/consultation-schedule-summary.tsx` if schedule comparison belongs there
- Test: `apps/web/features/document-review/components/document-review-quote-dialog.test.tsx`
- Test: `apps/web/features/document-review/components/quote-line-session-details.test.tsx`

**Interfaces:**
- Client quote review renders “You requested” and “Confirmed by your notary” values.
- Reviewer-confirmed document type and signing status are read-only.
- A counter-proposed time must be accepted before final appointment creation.

- [ ] **Step 1: Write failing client UI tests** for unchanged values, changed values, read-only confirmed fields, and counterproposal acceptance.
- [ ] **Step 2: Run focused UI tests** and verify failure.
- [ ] **Step 3: Implement the comparison display and acceptance gating** using the response fields from Task 2.
- [ ] **Step 4: Run focused tests and typecheck** and verify pass.
- [ ] **Step 5: Commit** with `feat(web): show confirmed quote values to clients`.

### Task 8: Migration review, integration verification, and handoff

**Files:**
- Modify: affected test fixtures/mocks discovered by the preceding tasks
- Review: `docs/superpowers/specs/2026-10-15-document-review-confirmations-design.md`
- Review: all commits from Tasks 1–7

- [ ] **Step 1: Run package-level contract, backend, and web focused suites.**
- [ ] **Step 2: Run full typechecks for contracts, backend, and web.**
- [ ] **Step 3: Run `git diff --check` and inspect the migration SQL.**
- [ ] **Step 4: Run the guarded database-target commands only after confirming this branch’s approved database mapping; do not guess a database.**
- [ ] **Step 5: Run the full repository test suite if the environment supports it.**
- [ ] **Step 6: Review authorization, legacy request behavior, and client/server confirmation invariants.**
- [ ] **Step 7: Commit any fixture or integration corrections separately.**
