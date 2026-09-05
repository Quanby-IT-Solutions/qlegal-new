# Secretary ENP Reassignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a secretary see ENP-cancelled appointments in their sub-organization, propose a replacement ENP, and let the client/principal accept or deny the lawyer change.

**Architecture:** Preserve the original ENP-cancelled appointment as the audit record. Add an appointment reassignment proposal table that points from the cancelled appointment to a proposed ENP and, after acceptance, to a new replacement appointment. Client denial finalizes the proposal and leaves the already implemented cancellation-credit behavior in place.

**Tech Stack:** Turborepo, pnpm, Drizzle + PostgreSQL, NestJS, oRPC contracts, Better Auth roles/session context, Next.js App Router, TanStack Query, Tailwind v4 + shadcn/ui.

**Spec:** User request in chat on 2026-09-03. No standalone product spec exists yet.

## Global Constraints

- Use `pnpm`, never npm/yarn.
- Do not create barrel files under `apps/`.
- Co-locate app-only types with the code that uses them.
- Backend feature modules stay under `apps/backend/src/modules/v1/`.
- oRPC contracts are defined first in `packages/contracts/src/modules/v1/`.
- Drizzle schema changes live in `packages/db/src/schema.ts`; generate a migration with `pnpm db:generate`.
- Secretary scope must be derived from `secretary_sub_org_memberships` joined to `enp_profiles.sub_org_id`.
- Current wallet/token behavior already exists: `AppointmentsService.finalizeCancellation()` calls `TokensService.creditFromCancelledMeeting()` for succeeded meeting payments, which creates `client_token_ledger.entry_type = "cancel_credit"` and detaches the `payment_intents.appointment_id`.
- Do not touch existing dirty ticket-admin files unless this feature later requires it.

---

## Product Decisions

### Recommended Flow

1. ENP cancels an appointment using the existing cancellation endpoint.
2. If the cancelled ENP belongs to the secretary's sub-org, the appointment appears in a new secretary "Cancelled" work queue.
3. Secretary proposes a replacement ENP from the same sub-org.
4. Client/principal sees a "Lawyer change requested" panel on the cancelled appointment.
5. If the client accepts:
   - Create a new appointment with the same core details, documents, booked document types, signer counts, and session mode.
   - Assign the new appointment to the replacement ENP.
   - Mark the reassignment proposal `accepted`.
   - Link `acceptedReplacementAppointmentId`.
   - Keep the original appointment `cancelled`.
   - Let existing quote/payment rules decide whether the new ENP must send or confirm a quote.
6. If the client denies:
   - Mark the proposal `denied`.
   - Leave the original appointment `cancelled`.
   - No additional wallet action is needed if the original ENP cancellation already credited the paid amount. Add a reconciliation guard to credit only if a succeeded payment exists and no cancel-credit ledger exists.

### Why New Appointment Instead Of Reopening The Cancelled One

The existing cancellation path sets `status = "cancelled"`, clears `canStart/canRejoin`, detaches succeeded payment intents from the appointment, and credits the client token wallet. Reassigning by mutating the cancelled appointment back to active would blur audit history and risks double-credit or stale payment links. A replacement appointment keeps the original cancellation clear and makes acceptance/denial idempotent.

### Clarifications To Confirm Before Implementation

- Should "Clients/Principal" mean only `appointments.client_user_id`, or any signer with `signer_role = "principal"` on the appointment?
- On acceptance, should the replacement appointment start at `pending`, `quote_sent`, or `confirmed`?
  Recommended: `pending` when no quote exists; `quote_sent` when the original quote/doc pricing should be reused; `confirmed` only if product explicitly wants the wallet credit auto-applied and fully covers the new quote.
- Should the same scheduled time be kept by default, or must the secretary pick a new schedule?
  Recommended: default to original time but allow secretary to edit before submitting.
- Should the replacement ENP be limited to same sub-org only?
  Recommended: yes for the secretary flow.
- Should client denial automatically trigger a cash refund request, or only keep funds in QLegal wallet/Qredit?
  Current implementation converts succeeded appointment payments into cancel-credit tokens, not automatic cash refund.

---

## File Structure

- Modify `packages/db/src/schema.ts`: add `appointment_reassignment_proposals` table and relations.
- Generate `packages/db/src/migrations/<timestamp>_appointment_reassignment_proposals/migration.sql`.
- Modify `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`: add cancelled summary, candidate ENP, create proposal input/result schemas.
- Modify `packages/contracts/src/modules/v1/secretary/secretary.contract.ts`: add secretary reassignment endpoints.
- Modify `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`: add client-facing reassignment proposal schemas and appointment response fields.
- Modify `packages/contracts/src/modules/v1/appointments/appointments.contract.ts`: add client accept/deny endpoints.
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.ts`: list cancelled reassignment queue, list candidate ENPs, create proposal.
- Modify `apps/backend/src/modules/v1/secretary/secretary.controller.ts`: implement new secretary procedures.
- Modify `apps/backend/src/modules/v1/appointments/appointments.service.ts`: shape active proposal, accept proposal, deny proposal, create replacement appointment, reconcile wallet credit on denial.
- Modify `apps/backend/src/modules/v1/appointments/appointments.controller.ts`: implement client decision procedures.
- Modify `apps/web/features/secretary/api/secretary.hooks.ts`: add queries/mutations and cache invalidation.
- Modify `apps/web/features/secretary/lib/secretary-requests-view.ts`: add cancelled/reassignment view helpers.
- Modify `apps/web/features/secretary/components/secretary-requests-content.tsx`: add cancelled summary tab/table and reassignment dialog.
- Create `apps/web/features/secretary/components/secretary-reassign-enp-dialog.tsx`: choose replacement ENP, optional notes/schedule, submit proposal.
- Modify `apps/web/features/appointments/api/appointments.hooks.ts`: add accept/deny proposal mutations.
- Create `apps/web/features/appointments/components/appointment-enp-change-request-panel.tsx`: client accept/deny UI.
- Modify `apps/web/features/appointments/components/client-appointment-card.tsx`: render proposal panel for cancelled appointments with pending proposal.
- Add/modify backend specs:
  - `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
  - `apps/backend/src/modules/v1/secretary/secretary.controller.spec.ts`
  - `apps/backend/src/modules/v1/appointments/appointments.controller.spec.ts`
  - Add focused service specs if current appointment service specs support mocking this path.
- Add/modify frontend tests:
  - `apps/web/features/secretary/lib/secretary-requests-view.test.ts`
  - `apps/web/features/appointments/components/client-appointment-card.test.tsx`
  - New component test for `secretary-reassign-enp-dialog.tsx`.

---

### Task 1: Database Model

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<generated>_appointment_reassignment_proposals/migration.sql`

**Interfaces:**
- Produces table `appointmentReassignmentProposals`.
- Status values: `"pending" | "accepted" | "denied" | "withdrawn" | "expired"`.
- Foreign keys:
  - `appointmentId -> appointments.id`
  - `originalEnpUserId -> users.id`
  - `proposedEnpUserId -> users.id`
  - `requestedByUserId -> users.id`
  - `decidedByUserId -> users.id`
  - `acceptedReplacementAppointmentId -> appointments.id`

- [ ] Add failing schema/type expectations in a lightweight schema test if the package has a schema export test. Otherwise rely on backend service tests in Task 3.
- [ ] Add `appointmentReassignmentProposals` to `packages/db/src/schema.ts` near the appointment tables:

```ts
export type AppointmentReassignmentProposalStatus =
	| "pending"
	| "accepted"
	| "denied"
	| "withdrawn"
	| "expired"

export const appointmentReassignmentProposals = createTable(
	"appointment_reassignment_proposals",
	t => ({
		id: t
			.text("id")
			.primaryKey()
			.default(sql`gen_random_uuid()::text`),
		appointmentId: t
			.text("appointment_id")
			.notNull()
			.references(() => appointments.id, { onDelete: "cascade" }),
		originalEnpUserId: t
			.text("original_enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		proposedEnpUserId: t
			.text("proposed_enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		requestedByUserId: t
			.text("requested_by_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "restrict" }),
		status: t
			.text("status")
			.notNull()
			.default("pending")
			.$type<AppointmentReassignmentProposalStatus>(),
		secretaryNote: t.text("secretary_note"),
		clientDecisionReason: t.text("client_decision_reason"),
		acceptedReplacementAppointmentId: t
			.text("accepted_replacement_appointment_id")
			.references(() => appointments.id, { onDelete: "set null" }),
		decidedByUserId: t.text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
		decidedAt: t.timestamp("decided_at"),
		expiresAt: t.timestamp("expires_at"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("appointment_reassignment_proposals_appointment_idx").on(t.appointmentId),
		index("appointment_reassignment_proposals_original_enp_idx").on(t.originalEnpUserId),
		index("appointment_reassignment_proposals_proposed_enp_idx").on(t.proposedEnpUserId),
		index("appointment_reassignment_proposals_requested_by_idx").on(t.requestedByUserId),
		index("appointment_reassignment_proposals_status_idx").on(t.status),
		uniqueIndex("appointment_reassignment_proposals_pending_appointment_uidx")
			.on(t.appointmentId)
			.where(sql`${t.status} = 'pending'`),
	]
)
```

- [ ] Add relations for the new table in the existing `defineRelations()` block.
- [ ] Add the table to the exported `schema` object.
- [ ] Run `pnpm db:generate`.
- [ ] Review generated SQL for the partial unique index and foreign keys.
- [ ] Commit:

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "feat: add appointment reassignment proposals"
```

### Task 2: Contract Schemas And Routes

**Files:**
- Modify: `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- Modify: `packages/contracts/src/modules/v1/secretary/secretary.contract.ts`
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.contract.ts`

**Interfaces:**
- Produces secretary endpoints:
  - `secretary.cancelledAppointments`
  - `secretary.reassignmentCandidates`
  - `secretary.createReassignmentProposal`
- Produces appointment endpoints:
  - `appointment.acceptEnpReassignment`
  - `appointment.denyEnpReassignment`

- [ ] Add schemas:

```ts
export const AppointmentReassignmentProposalStatusEnum = z.enum([
	"pending",
	"accepted",
	"denied",
	"withdrawn",
	"expired",
])

export const AppointmentReassignmentProposalSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	originalEnpUserId: z.string(),
	originalEnpName: z.string(),
	proposedEnpUserId: z.string(),
	proposedEnpName: z.string(),
	status: AppointmentReassignmentProposalStatusEnum,
	secretaryNote: z.string().nullable(),
	clientDecisionReason: z.string().nullable(),
	acceptedReplacementAppointmentId: z.string().nullable(),
	decidedAt: z.string().nullable(),
	expiresAt: z.string().nullable(),
	createdAt: z.string(),
	updatedAt: z.string(),
})
```

- [ ] Add `activeReassignmentProposal: AppointmentReassignmentProposalSchema.nullable().optional()` to `AppointmentSchema`.
- [ ] Add secretary cancelled queue schema with payment/wallet flags:

```ts
export const SecretaryCancelledAppointmentSchema = SecretaryAppointmentSchema.extend({
	cancelledBy: z.enum(["client", "enp"]).nullable(),
	cancelReasonCode: z.string().nullable(),
	declineReason: z.string().nullable(),
	quoteTotalPhp: z.number().int().nonnegative().nullable(),
	bookingPaymentMethod: z.enum(["cash", "online"]).nullable(),
	releasedPaymentCreditPhp: z.number().int().nonnegative().nullable(),
	activeReassignmentProposal: AppointmentReassignmentProposalSchema.nullable(),
})
```

- [ ] Add `SecretaryReassignmentCandidateSchema` with `id`, `name`, `email`, `subOrgId`, `activeAppointmentCount`.
- [ ] Add `CreateSecretaryReassignmentProposalInputSchema`:

```ts
export const CreateSecretaryReassignmentProposalInputSchema = z.object({
	appointmentId: z.string().min(1),
	proposedEnpUserId: z.string().min(1),
	secretaryNote: z.string().trim().max(1000).optional(),
})
```

- [ ] Add `DecideAppointmentReassignmentInputSchema`:

```ts
export const DecideAppointmentReassignmentInputSchema = z.object({
	appointmentId: z.string().min(1),
	proposalId: z.string().min(1),
	reason: z.string().trim().max(1000).optional(),
})
```

- [ ] Wire oRPC routes using paths:
  - `GET /secretary/appointments/cancelled`
  - `GET /secretary/appointments/{appointmentId}/reassignment-candidates`
  - `POST /secretary/appointments/{appointmentId}/reassignment-proposals`
  - `POST /appointments/{id}/enp-reassignment/accept`
  - `POST /appointments/{id}/enp-reassignment/deny`
- [ ] Run `pnpm --filter @repo/contracts test`.
- [ ] Commit:

```bash
git add packages/contracts/src/modules/v1/secretary packages/contracts/src/modules/v1/appointments
git commit -m "feat: add appointment reassignment contracts"
```

### Task 3: Secretary Backend Write Flow

**Files:**
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.controller.spec.ts`

**Interfaces:**
- Consumes `appointmentReassignmentProposals`.
- Produces:
  - `listCancelledAppointments(secretaryUserId, input)`
  - `listReassignmentCandidates(secretaryUserId, appointmentId)`
  - `createReassignmentProposal(secretaryUserId, input)`

- [ ] Add service tests:
  - secretary sees ENP-cancelled appointments for ENPs in their sub-org.
  - secretary does not see client-cancelled appointments in the reassignment queue unless product asks for them.
  - secretary cannot create proposal for appointment outside their sub-org.
  - proposed ENP must be in the same sub-org.
  - proposed ENP cannot equal original ENP.
  - only one pending proposal per appointment.
- [ ] Implement `listCancelledAppointments` by joining `appointments`, original ENP `users`, active proposal rows, and payment/ledger data.
- [ ] Implement `listReassignmentCandidates` by loading the cancelled appointment, checking secretary scope, then listing active ENPs in the same sub-org except the original ENP.
- [ ] Implement `createReassignmentProposal` in a transaction:
  - lock/read appointment.
  - require `status = "cancelled"` and `cancelledBy = "enp"`.
  - require secretary can act for original and proposed ENP via sub-org scope.
  - reject if an active pending proposal exists.
  - insert pending proposal.
  - emit `appointments:updated` to the client, original ENP, and proposed ENP.
- [ ] Add controller procedures with `@Roles("secretary")`.
- [ ] Run:

```bash
pnpm --filter @repo/backend test -- secretary
```

- [ ] Commit:

```bash
git add apps/backend/src/modules/v1/secretary
git commit -m "feat: let secretaries propose replacement enps"
```

### Task 4: Client Decision Backend Flow

**Files:**
- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/appointments/appointments.controller.ts`
- Modify: `apps/backend/src/modules/v1/appointments/appointments.controller.spec.ts`
- Add or modify focused service spec for reassignment decisions.

**Interfaces:**
- Consumes pending proposals.
- Produces:
  - `acceptEnpReassignment(ctx, input): Promise<Appointment>`
  - `denyEnpReassignment(ctx, input): Promise<Appointment>`

- [ ] Add tests:
  - client can accept pending proposal for their cancelled appointment.
  - unrelated user cannot accept/deny.
  - accepted proposal creates replacement appointment assigned to proposed ENP.
  - appointment documents and booked document types are copied to the replacement appointment.
  - accepting twice is idempotent or returns a clear conflict without creating duplicates.
  - denial marks proposal denied.
  - denial calls the existing credit reconciliation path only if paid amount was not already credited.
- [ ] Implement `shapeMany()` support for `activeReassignmentProposal`.
- [ ] Implement `acceptEnpReassignment` in a transaction:
  - require authenticated client or confirmed principal, depending on clarified product rule.
  - require source appointment `status = "cancelled"` and proposal `status = "pending"`.
  - create replacement appointment with copied fields and `enpUserId = proposedEnpUserId`.
  - copy `appointment_documents` and `appointment_document_types`.
  - set replacement status to the clarified status. Recommended initial implementation: `pending`.
  - update proposal to `accepted`, set `acceptedReplacementAppointmentId`, `decidedByUserId`, `decidedAt`.
  - emit updates to client, original ENP, proposed ENP.
- [ ] Implement `denyEnpReassignment`:
  - require same authorization as accept.
  - mark proposal `denied`.
  - call a small helper `ensureCancelledPaymentCreditedToTokens(appointmentId)` that finds succeeded meeting payment and checks for existing `clientTokenLedger.entryType in ("cancel_credit", "cancel_credit_migration")` before calling `tokens.creditFromCancelledMeeting()`.
  - emit `appointments:updated`.
- [ ] Add no-show guard: proposals are not allowed for `cancelReasonCode = "client_unresponsive"` unless product wants replacement after no-show.
- [ ] Run:

```bash
pnpm --filter @repo/backend test -- appointments
```

- [ ] Commit:

```bash
git add apps/backend/src/modules/v1/appointments
git commit -m "feat: let clients decide enp reassignment"
```

### Task 5: Secretary UI Redesign

**Files:**
- Modify: `apps/web/features/secretary/api/secretary.hooks.ts`
- Modify: `apps/web/features/secretary/lib/secretary-requests-view.ts`
- Modify: `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-reassign-enp-dialog.tsx`
- Modify: `apps/web/features/secretary/lib/secretary-requests-view.test.ts`

**Interfaces:**
- Consumes secretary cancelled queue and candidate APIs.
- Produces visible cancelled summary and reassignment action.

- [ ] Add `cancelled` to `SecretaryRequestsView` and `SECRETARY_REQUEST_VIEWS` with label `Cancelled`.
- [ ] Add hooks:
  - `useSecretaryCancelledAppointmentsQuery(input, options?)`
  - `useSecretaryReassignmentCandidatesQuery(appointmentId, options?)`
  - `useCreateSecretaryReassignmentProposalMutation()`
- [ ] Add lib tests for search param parsing and tab persistence.
- [ ] Redesign the requests page first screen:
  - Top summary metrics: needs quote, quote sent, cancelled pending reassignment, awaiting client decision.
  - Existing table tabs remain.
  - Cancelled tab shows title, original ENP, status/reason, scheduled time, paid/credit indicator, proposal status, actions.
- [ ] Add `SecretaryReassignEnpDialog`:
  - Candidate ENP select.
  - Optional note textarea.
  - Submit disabled when candidate missing or same as original.
  - On success, invalidate secretary queries and show toast.
- [ ] Keep table responsive with existing shadcn `Table`, `Select`, `Badge`, `Button`, and existing Hugeicons usage.
- [ ] Run:

```bash
pnpm --filter @repo/web test -- secretary
pnpm --filter @repo/web typecheck
```

- [ ] Commit:

```bash
git add apps/web/features/secretary
git commit -m "feat: add secretary cancelled appointment reassignment UI"
```

### Task 6: Client/Principal Decision UI

**Files:**
- Modify: `apps/web/features/appointments/api/appointments.hooks.ts`
- Create: `apps/web/features/appointments/components/appointment-enp-change-request-panel.tsx`
- Modify: `apps/web/features/appointments/components/client-appointment-card.tsx`
- Modify: `apps/web/features/appointments/components/client-appointment-card.test.tsx`

**Interfaces:**
- Consumes `appointment.activeReassignmentProposal`.
- Produces accept/deny controls.

- [ ] Add hooks:
  - `useAcceptEnpReassignmentMutation()`
  - `useDenyEnpReassignmentMutation()`
- [ ] Add component test:
  - panel renders proposed ENP.
  - accept calls mutation with appointment/proposal IDs.
  - deny requires confirmation and optional reason.
  - panel is hidden when proposal is absent or not pending.
- [ ] Implement `AppointmentEnpChangeRequestPanel`:
  - Show original ENP and proposed ENP.
  - Show secretary note if present.
  - Accept button.
  - Deny button with confirm dialog and optional reason.
  - On accept success, route or link to replacement appointment if returned.
  - On deny success, rely on existing wallet notice copy.
- [ ] Render the panel in `ClientAppointmentCard` before `AppointmentEnpCancelledPaymentNotice` for cancelled appointments with pending proposals.
- [ ] Run:

```bash
pnpm --filter @repo/web test -- client-appointment-card
pnpm --filter @repo/web typecheck
```

- [ ] Commit:

```bash
git add apps/web/features/appointments
git commit -m "feat: let clients approve enp changes"
```

### Task 7: Notification And Realtime Polish

**Files:**
- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Optional modify: transactional email templates if the project keeps them in backend mail config.

**Interfaces:**
- Emits socket events and transactional emails for proposal create/accept/deny.

- [ ] On proposal create, emit `appointments:updated` to client, original ENP, proposed ENP.
- [ ] On accept/deny, emit `appointments:updated` to client, original ENP, proposed ENP.
- [ ] If mail templates exist for appointments, add:
  - `appointment_enp_reassignment_requested`
  - `appointment_enp_reassignment_accepted`
  - `appointment_enp_reassignment_denied`
- [ ] If templates do not exist or are external, record the event in the plan follow-up and ship socket-only first.
- [ ] Run affected backend tests.
- [ ] Commit:

```bash
git add apps/backend/src/modules/v1/appointments apps/backend/src/modules/v1/secretary
git commit -m "feat: notify appointment reassignment parties"
```

### Task 8: End-To-End Verification

**Files:**
- No required source edits unless tests expose issues.

**Interfaces:**
- Verifies the integrated secretary/client reassignment flow.

- [ ] Seed or create users:
  - secretary in sub-org A.
  - original ENP in sub-org A.
  - proposed ENP in sub-org A.
  - unrelated ENP in sub-org B.
  - client/principal.
- [ ] Create appointment with original ENP, attach booking documents, send/accept quote, and simulate succeeded payment.
- [ ] Original ENP cancels appointment.
- [ ] Verify client token wallet has cancel-credit from existing `TokensService.creditFromCancelledMeeting()`.
- [ ] Secretary sees cancelled queue and proposes proposed ENP.
- [ ] Client accepts and verify replacement appointment exists.
- [ ] Repeat from fresh cancelled appointment and deny proposal; verify no duplicate wallet credit ledger row.
- [ ] Run full quality gate:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

- [ ] Commit final fixes:

```bash
git add .
git commit -m "test: verify appointment enp reassignment flow"
```

---

## Risks And Mitigations

- **Double crediting wallet/token balance:** Use payment intent idempotency checks already present in `TokensService.creditFromCancelledMeeting()` and add tests around denial.
- **Reopening cancelled appointments by accident:** Never change original appointment from `cancelled`; accepted proposals create a new appointment.
- **Secretary overreach across tenants:** Every secretary write path must validate original and proposed ENP through `secretarySubOrgMemberships`.
- **Payment ambiguity:** Current implementation converts succeeded cancellation payments into Qredit/token cancel credit, not automatic cash refund. Product should confirm whether denial should stay wallet-only or also create refund request.
- **Principal authorization ambiguity:** Start with `clientUserId` only unless product confirms document-assigned principal signers can decide.

## Self-Review

- Spec coverage: secretary cancelled summary, reassignment, client/principal decision, and payment-to-wallet behavior are covered.
- Existing implementation check: wallet/token conversion after ENP cancellation is already implemented through `AppointmentsService.finalizeCancellation()` and `TokensService.creditFromCancelledMeeting()`.
- Gaps requiring clarification: principal authorization scope, replacement appointment status, schedule editing, and cash refund vs wallet-only denial behavior.
- Placeholder scan: no implementation step relies on TBD placeholders; optional mail template work is explicitly scoped as conditional because template storage was not fully inspected.
