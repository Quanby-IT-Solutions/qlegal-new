# Appointment Reassignment Lifecycle Implementation Plan

> Agentic workers: execute tasks in order; each checklist item is a reviewable unit.

Goal: retain cancelled appointment sources as audit records while making accepted replacements live, role-safe, and visible to secretaries.

Architecture: use the existing replacement appointment created by acceptEnpReassignment. Add a secretary history endpoint from appointment_reassignment_proposals. The web requests page consumes it in a Reassigned tab. Shared appointment UI derives its controls and cancellation copy from the current viewer.

Spec: docs/superpowers/specs/2026-09-08-appointment-reassignment-lifecycle-design.md

## Constraints

- Never revive the ENP-cancelled source; the accepted replacement is the live appointment.
- Preserve schedule, document fee snapshots, documents, payment association, and status progression on the replacement.
- Only the source appointment client can accept or deny a proposal.
- Scope every secretary query to the authenticated secretary assigned sub-organization.

## Task 1: Contract and scoped reassignment history

Files: packages/contracts/src/modules/v1/secretary/secretary.schema.ts, secretary.schema.test.ts, secretary.contract.ts; apps/backend/src/modules/v1/secretary/secretary.controller.ts, secretary.service.ts, secretary.service.spec.ts.

- [ ] First add a failing schema test that parses one pending proposal with a null replacement and one accepted proposal with a confirmed replacement.
- [ ] Define SecretaryReassignmentSchema as proposal, sourceAppointment, and nullable replacementAppointment. Define SecretaryPaginatedReassignmentsSchema from the existing page schema.
- [ ] Add GET /secretary/appointment-reassignments with SecretaryScopedListInputSchema and the paginated history output.
- [ ] Add listAppointmentReassignments(secretaryUserId, input) to SecretaryService and a typed controller handler.
- [ ] Query from appointmentReassignmentProposals, accept only pending and accepted statuses, join source and nullable accepted replacement, scope original or proposed ENP to assigned ENPs, filter source scheduledAt by the supplied dates, sort proposal updatedAt descending, and paginate.
- [ ] Add service tests for pending and accepted rows, nullable legacy replacement, ENP scope, and exclusion of accepted sources from listCancelledAppointments.
- [ ] Run pnpm --filter @repo/contracts test secretary.schema.test.ts and pnpm --filter backend test secretary.service.spec.ts.
- [ ] Commit as feat: add secretary reassignment history.

## Task 2: Replacement lifecycle regression coverage

Files: apps/backend/src/modules/v1/appointments/appointments.service.ts; create appointments-reassignment.service.spec.ts.

- [ ] Write failing tests for four accept paths: succeeded online payment and cash produce confirmed; quoted unpaid produces quote_sent; unquoted produces pending.
- [ ] Each test must assert that the source is still cancelled, the replacement preserves scheduledAt and document fee total, and the payment intent is linked to the replacement when paid.
- [ ] In acceptEnpReassignment, compute replacementStatus, replacementBookingPaymentMethod, and replacementConfirmedAt once before insertion. Continue deriving canStart through shapeMany; do not set it manually.
- [ ] Run pnpm --filter backend test appointments-reassignment.service.spec.ts.
- [ ] Commit as test: cover reassigned appointment lifecycle.

## Task 3: Client-only decisions and ENP-safe cancellation copy

Files: apps/web/features/appointments/components/appointment-detail-page-content.tsx and test; appointment-enp-cancelled-payment-notice.tsx; create appointment-enp-cancelled-payment-notice.test.tsx.

- [ ] Add a failing detail-page test where profile id equals the proposed ENP id and a pending proposal exists; Lawyer Change Requested, Accept Change, and Deny Change must be absent.
- [ ] Add a failing notice test for an ENP viewer; it must say the appointment was cancelled and must not contain available in your wallet.
- [ ] Render AppointmentEnpChangeRequestPanel only when profile.id equals appointment.clientId.
- [ ] Make the payment notice require viewer client or enp. Keep existing credit copy for client. For ENP display: This appointment was cancelled, optional reason, then A secretary may arrange a replacement ENP. No client payment action is required from you.
- [ ] Run pnpm --filter @repo/web exec vitest run features/appointments/components/appointment-detail-page-content.test.tsx features/appointments/components/appointment-enp-cancelled-payment-notice.test.tsx.
- [ ] Commit as fix: scope reassignment decisions to clients.

## Task 4: Secretary Reassigned tab

Files: apps/web/features/secretary/api/secretary.hooks.ts; lib/secretary-requests-view.ts and test; components/secretary-requests-content.tsx and test.

- [ ] Add reassigned to SecretaryRequestsView and request query serialization as view=reassigned. Add tests for parse and serialization.
- [ ] Add useSecretaryAppointmentReassignmentsQuery using api.secretary.appointmentReassignments.queryOptions and namespace invalidation already used by create reassignment mutation.
- [ ] Add a Reassigned tab. Its query is enabled only while selected.
- [ ] Add a table showing source title/time, original ENP, proposed ENP, secretary note, proposal state, replacement status/time.
- [ ] Pending rows show Awaiting client. Accepted rows show Reassigned and the current replacement status. Accepted legacy rows with no replacement show Replacement unavailable. Do not render reassignment controls in this history table.
- [ ] Add a component test that selects Reassigned and verifies pending, accepted, and confirmed states.
- [ ] Run pnpm --filter @repo/web exec vitest run features/secretary/lib/secretary-requests-view.test.ts features/secretary/components/secretary-requests-content.test.tsx.
- [ ] Commit as feat: show secretary reassignment history.

## Task 5: Cross-role verification

- [ ] Run focused contract, backend, and web tests from Tasks 1 through 4.
- [ ] Run pnpm --filter @repo/contracts typecheck, pnpm --filter backend typecheck, and pnpm --filter @repo/web typecheck.
- [ ] Manually verify: client accepts the change; proposed ENP sees the confirmed replacement and can start it in the normal session window; original ENP sees no wallet or decision controls; secretary sees pending and accepted Reassigned rows while Cancelled stays actionable.
