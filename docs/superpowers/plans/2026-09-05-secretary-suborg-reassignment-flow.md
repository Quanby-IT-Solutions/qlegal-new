# Secretary Sub-Org Reassignment Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make secretary workspaces tenant-branded, scope cancelled appointment reassignment to the secretary's current sub-org period, notify clients when ENP reassignment is requested, align upload-detail cancellation with appointment detail behavior, and preserve paid quote state when an ENP-cancelled appointment is reassigned.

**Architecture:** Keep routing files thin and put UI changes in `apps/web/features/*`. Keep API changes contract-first through `packages/contracts`, with backend behavior in `apps/backend/src/modules/v1/*`. Treat ENP cancellation reassignment as an audit-preserving flow: the original appointment remains cancelled, and acceptance creates a replacement appointment that inherits schedule, documents, quote amounts, and paid status.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui, TanStack Query, oRPC, NestJS, Drizzle ORM, PostgreSQL.

**Spec:** User request on 2026-09-05: secretary sidebar branding from sub-org name/logo; secretary cancelled list limited to cancellations after sub-org membership; client toast for ENP reassignment requests; upload-detail cancel button parity; paid ENP cancellation should not save quote into wallet when reassignment preserves price and schedule.

## Global Constraints

- Use `pnpm`, never `npm` or `yarn`.
- No barrel files in `apps/`.
- Co-locate app-only types with usage; do not create `*.types.ts` under `apps/`.
- Next.js `app/` files stay routing-only; feature logic belongs in `features/`.
- Use shadcn/ui and existing Hugeicons patterns for interactive controls.
- Use TanStack Query invalidation through existing oRPC keys.
- Use Drizzle schema fields and existing service patterns; do not hand-write ad hoc SQL in app code.
- Treat paid quote reassignment as payment transfer only after client accepts the replacement ENP; if the client denies the reassignment, then release the paid amount to wallet as the current fallback behavior.

---

## File Map

- Modify `apps/web/features/secretary/components/secretary-sidebar-shell.tsx`: pass tenant brand name/logo into `SidebarBrandLink`; adjust mobile header copy.
- Modify `apps/web/features/navigation/components/sidebar-brand-link.test.tsx`: add secretary/firm branding expectations if current tests do not cover this caller.
- Modify `packages/db/src/schema.ts`: add `enp_profiles.sub_org_joined_at`.
- Create `packages/db/src/migrations/20260905120000_enp_sub_org_joined_at/migration.sql`: backfill ENP sub-org join timestamps.
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.ts`: scope assigned ENPs with ENP sub-org membership metadata and filter cancelled appointments by ENP join date.
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`: add regression tests for cancelled rows before and after membership start.
- Modify `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`: add membership/sub-org metadata only if UI or tests need it; otherwise leave contract stable.
- Modify `apps/backend/src/modules/v1/appointments/appointments.service.ts`: change accept/deny reassignment payment behavior; emit a client-visible update when a proposal is created or loaded.
- Modify `apps/backend/src/modules/v1/appointments/lib/meeting-payment-credit.ts`: add helper if payment-intent transfer logic is already centralized there.
- Modify `apps/backend/src/modules/v1/appointments/lib/booking-quote-payment.ts`: add helper only if confirmed paid quote state is calculated here.
- Modify `apps/backend/src/modules/v1/appointments/appointments.controller.spec.ts` or `appointments.service` specs: cover paid reassignment acceptance and denial.
- Modify `apps/web/features/navigation/components/principal-document-approved-notifier.tsx` or create `apps/web/features/navigation/components/client-enp-reassignment-notifier.tsx`: add client toast for pending ENP reassignment requests.
- Modify `apps/web/features/navigation/components/site-nav.tsx`: mount the new notifier for client/principal role shells.
- Modify `apps/web/features/appointments/components/appointment-enp-change-request-panel.tsx`: update success/denial copy to match preserved paid quote behavior.
- Modify `apps/web/features/appointments/api/appointments.hooks.ts`: invalidate appointment list/detail on accept/deny and support toast route if needed.
- Modify `apps/web/features/document-review/components/document-review-detail-page-content.tsx`: make cancel affordance and conditions match `DocumentReviewCard`.
- Modify `apps/web/features/document-review/components/document-review-detail-page-content.test.tsx`: assert cancel button visibility for `open`, `pending`, and `quote_sent` client uploads.
- Run affected backend tests plus `pnpm lint` and `pnpm typecheck`.

## Task 1: Secretary Sidebar Uses Sub-Org Brand

**Files:**

- Modify: `apps/web/features/secretary/components/secretary-sidebar-shell.tsx`
- Test: `apps/web/features/navigation/components/sidebar-brand-link.test.tsx`

**Interfaces:**

- Consumes: `profile?: UserProfile | SessionBootstrap | null`, where `SessionBootstrap.firmBranding` has `{ name, logoUrl }`.
- Produces: `SidebarBrandLink` receives `brandName={profile?.firmBranding?.name}` and `logoUrl={profile?.firmBranding?.logoUrl}`.

- [ ] Update `SecretarySidebarShell` to accept and use the existing `profile` prop:

```tsx
export function SecretarySidebarShell({ user, profile, children }: SecretarySidebarShellProps) {
	const firmBranding = profile?.firmBranding ?? null
	const brandName = firmBranding?.name ?? null
	const logoUrl = firmBranding?.logoUrl ?? null
```

- [ ] Pass the brand fields into the sidebar header:

```tsx
<SidebarBrandLink
	href={"/secretary" as Route}
	portalLabel="Secretary Console"
	brandName={brandName}
	logoUrl={logoUrl}
/>
```

- [ ] Change the mobile header title from the hard-coded console label to the firm name when present:

```tsx
<p className="truncate text-sm font-medium">{brandName ?? "Secretary Console"}</p>
<p className="text-muted-foreground truncate text-xs">
	{brandName ? "Secretary Console" : user.email}
</p>
```

- [ ] Add or extend a component test that renders `SidebarBrandLink` with `brandName="Firm One"` and `logoUrl="https://example.test/logo.png"` and expects the link label to include `Firm One Secretary Console` and the image alt text to be `Firm One logo`.

- [ ] Run the relevant test:

```bash
pnpm --filter web test sidebar-brand-link
```

Expected: the firm branding test passes and existing Quanby/NotarioPH branding tests still pass.

## Task 2: Scope Secretary Cancelled Appointments To Membership Period

**Files:**

- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Test: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`

**Interfaces:**

- Produces: `enp_profiles.sub_org_joined_at` for the ENP's current sub-org membership start.
- Behavior: cancelled secretary rows must satisfy `appointments.cancelledBy = 'enp'`, same current sub-org, and `appointments.updatedAt >= enp_profiles.sub_org_joined_at`.

- [ ] Add `subOrgJoinedAt` to `enpProfiles` in `packages/db/src/schema.ts`:

```ts
subOrgJoinedAt: t.timestamp("sub_org_joined_at").notNull().defaultNow(),
```

- [ ] Create migration `packages/db/src/migrations/20260905120000_enp_sub_org_joined_at/migration.sql`:

```sql
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "sub_org_joined_at" timestamp DEFAULT now() NOT NULL;

UPDATE "enp_profiles"
SET "sub_org_joined_at" = "created_at"
WHERE "sub_org_joined_at" IS NULL;
```

- [ ] Refactor `listAssignedEnps` internally to query `subOrgId` and `subOrgJoinedAt` while returning the existing public shape.

- [ ] Add a private helper:

```ts
private async listAssignedEnpScopes(secretaryUserId: string, requestedEnpUserId?: string): Promise<
	Array<{ enpUserId: string; enpName: string; subOrgId: string; subOrgJoinedAt: Date | string }>
> {
	// Same joins as listAssignedEnps:
	// secretary_sub_org_memberships -> enp_profiles -> users.
}
```

- [ ] Update `cancelledAppointmentWhere` or create a new cancelled-specific query path so the SQL enforces membership start. Prefer joining `secretarySubOrgMemberships` and `enpProfiles` in `listCancelledAppointments` rather than filtering in memory.

Concrete predicate:

```ts
and(
	eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
	eq(secretarySubOrgMemberships.subOrgId, enpProfiles.subOrgId),
	eq(enpProfiles.userId, appointments.enpUserId),
	gte(appointments.updatedAt, enpProfiles.subOrgJoinedAt)
)
```

- [ ] Apply the same restriction in `loadSecretaryCancelledAppointment`, so a direct reassignment URL cannot act on an older cancelled appointment.

- [ ] Keep ordinary `listAppointments`, `listDocumentReviews`, registry, ENB, and reports unchanged unless product decides they should also be membership-start scoped.

- [ ] Add a unit test with two cancelled appointments for the same ENP: one with `updatedAt` before `enpProfiles.subOrgJoinedAt` and one after. Assert only the after row is returned.

- [ ] Add a unit test that `createReassignmentProposal` rejects an appointment cancelled before the ENP sub-org join date.

- [ ] Run:

```bash
pnpm --filter backend test -- secretary.service.spec.ts
```

Expected: new scope tests pass and existing secretary scope tests still pass.

**Clarification resolved:** Use the ENP join date. This plan stores the current membership start on `enp_profiles.sub_org_joined_at` and uses it for cancelled appointment visibility.

## Task 3: Client Toast When Secretary Requests ENP Reassignment

**Files:**

- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Modify: `apps/web/features/navigation/components/site-nav.tsx`
- Create: `apps/web/features/navigation/components/client-enp-reassignment-notifier.tsx`
- Test: closest existing notifier test file, or add a focused test beside the new notifier if web test setup supports it.

**Interfaces:**

- Consumes websocket event `appointments:updated`.
- Produces toast: “Lawyer change requested” with action to open `/appointments/{appointmentId}`.

- [ ] In `createReassignmentProposal`, after insert and before returning, emit to the client:

```ts
this.events.emitToUser(appointment.clientUserId, "appointments:updated", {
	appointmentId: appointment.id,
	status: "cancelled",
	reassignmentRequested: true,
})
```

- [ ] Create `ClientEnpReassignmentNotifier` modeled after `principal-document-approved-notifier.tsx`.

- [ ] Subscribe to `appointments:updated`, ignore payloads without `reassignmentRequested === true`, dedupe by `appointmentId`, invalidate appointment queries, and show:

```tsx
toast.message("Lawyer change requested", {
	description: "Review the proposed replacement ENP for your cancelled appointment.",
	action: {
		label: "View",
		onClick: () => router.push(`/appointments/${appointmentId}` as Route),
	},
})
```

- [ ] Mount the notifier only for client/principal shells in `site-nav.tsx`, not for ENP, secretary, admin, or warehouse shells.

- [ ] Update `AppointmentEnpChangeRequestPanel` accept copy:

```ts
toast.success(`Appointment reassigned to ${replacement.enpName}. Your paid quote stays applied.`)
```

- [ ] Update denial copy:

```ts
toast.success("ENP change denied. Your paid amount is saved as credit for a future quote.")
```

- [ ] Run:

```bash
pnpm --filter web test principal-document-approved-notifier
pnpm --filter backend test -- secretary.service.spec.ts
```

Expected: client toast appears only for reassignment request events; backend event still reaches secretary and client update flows.

## Task 4: Upload Detail Cancel Button Parity

**Files:**

- Modify: `apps/web/features/document-review/components/document-review-detail-page-content.tsx`
- Test: `apps/web/features/document-review/components/document-review-detail-page-content.test.tsx`
- Compare: `apps/web/features/document-review/components/document-review-card.tsx`
- Compare: `apps/web/features/appointments/components/client-appointment-card.tsx`

**Interfaces:**

- Consumes: `useCancelDocumentReviewRequestMutation`.
- Produces: visible Cancel button for non-ENP uploads in statuses `open`, `pending`, and `quote_sent`, matching the card/list view.

- [ ] Reproduce the failure in a component test for `/upload-document/[id]` detail content with a principal/client profile and a `quote_sent` request. Assert the Cancel button is visible next to Review quote.

- [ ] Add tests for `open` and `pending` client requests. Assert the button is visible and calls `cancelMutation.mutateAsync(request.id)`.

- [ ] Add a negative test for ENP profile. Assert the client Cancel button is not visible.

- [ ] If the current implementation already has the button but the test fails, inspect the mocked profile role and route source. Fix the condition by extracting the shared predicate:

```ts
function canClientCancelUpload(status: DocumentReviewRequest["status"], isEnp: boolean): boolean {
	return !isEnp && (status === "open" || status === "pending" || status === "quote_sent")
}
```

Keep this helper in `document-review-detail-page-content.tsx` unless reused by 3+ files.

- [ ] Use the same predicate in `DocumentReviewCard` if the condition drift caused the mismatch.

- [ ] Run:

```bash
pnpm --filter web test document-review-detail-page-content
pnpm --filter web test document-review-card
```

Expected: detail page and mini card expose identical client cancel behavior for cancellable upload statuses.

## Task 5: Preserve Paid Quote On ENP Reassignment Acceptance

**Files:**

- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/wallet/wallet.service.ts` only if existing wallet methods need an option to skip ENP-cancel credit.
- Test: `apps/backend/src/modules/v1/appointments/appointments.service.spec.ts`
- Test: `apps/backend/src/modules/v1/wallet/wallet-fee.policy.spec.ts`

**Interfaces:**

- Existing: `acceptEnpReassignment(ctx, input): Promise<Appointment>`
- New behavior: when a cancelled source appointment has a paid online quote, accepting reassignment creates a replacement appointment with the same schedule and quote documents, marks it paid/confirmed, and moves the payment intent to the replacement appointment instead of crediting the client wallet.

- [ ] In `finalizeCancellation`, skip `tokens.creditFromCancelledMeeting` for normal ENP cancellations that remain eligible for reassignment. Preserve wallet credit for client cancellations and client-no-show flows.

Preferred change:

```ts
return this.finalizeCancellation(ctx, row, input.reason, "enp", {
	reasonCode: input.reasonCode,
	skipWalletCredit: true,
})
```

Apply this only in the ordinary ENP cancel path, not client no-show.

- [ ] In `acceptEnpReassignment`, load a succeeded payment intent for the source appointment before inserting the replacement.

- [ ] Set replacement status according to payment state:

```ts
const isPaid = Boolean(succeeded)
status: isPaid ? "confirmed" : source.quoteSentAt ? "quote_sent" : "pending",
quoteSentAt: source.quoteSentAt,
quoteNotes: source.quoteNotes,
bookingPaymentMethod: isPaid ? source.bookingPaymentMethod ?? "online" : source.bookingPaymentMethod,
confirmedAt: isPaid ? now : null,
```

- [ ] After replacement insert, if `succeeded` exists, update the payment intent:

```ts
await tx
	.update(paymentIntents)
	.set({
		appointmentId: replacement.id,
		metadata: {
			...existingMeta,
			reassignedFromAppointmentId: source.id,
			reassignedToAppointmentId: replacement.id,
			reassignedAt: now.toISOString(),
			originalEnpUserId: proposal.originalEnpUserId,
			replacementEnpUserId: proposal.proposedEnpUserId,
		},
		updatedAt: now,
	})
	.where(eq(paymentIntents.id, succeeded.id))
```

- [ ] Keep document `feePhp`, `edstCount`, `scheduledAt`, `durationMinutes`, `sessionMode`, and `appointmentPurpose` copied exactly as today.

- [ ] Do not require the replacement ENP to own matching `enpDocumentTypeId` for price preservation. If document type ownership does not match, keep `appointment_documents.fee_php` and set type links to `null`, as the current code already does.

- [ ] Update denial behavior: if the client denies the ENP change and the source appointment has a succeeded payment intent still attached, release it to wallet at denial time using the existing `tokens.creditFromCancelledMeeting`.

- [ ] Add a backend test: paid source appointment, ENP-cancelled, pending proposal, client accepts. Assert replacement status is `confirmed`, `scheduledAt` unchanged, document fees unchanged, payment intent `appointmentId` is replacement id, and no `cancel_credit` ledger entry is inserted.

- [ ] Add a backend test: same setup but client denies. Assert no replacement appointment is created and the existing wallet credit path runs once.

- [ ] Run:

```bash
pnpm --filter backend test -- appointments.service.spec.ts
pnpm --filter backend test -- wallet-fee.policy.spec.ts
```

Expected: paid accepted reassignment does not create client wallet credit; denied reassignment still gives the client future-use credit.

## Task 6: Secretary UI Copy For Paid Reassignment

**Files:**

- Modify: `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Modify: `apps/web/features/secretary/lib/reassignment-display.ts`
- Test: `apps/web/features/secretary/lib/reassignment-display.test.ts`

**Interfaces:**

- Consumes: `SecretaryCancelledAppointment.quoteTotalPhp`, `bookingPaymentMethod`, `releasedPaymentCreditPhp`, and `activeReassignmentProposal`.
- Produces: cancelled queue text that says paid quote is preserved for reassignment, not automatically saved into wallet.

- [ ] Change queue summary helper from `All time` to `Since ENP joined sub-org` once Task 2 is complete.

- [ ] In cancelled rows, when `bookingPaymentMethod` is not null and no proposal has been denied, show “Paid quote stays with replacement if client accepts.”

- [ ] Only show `releasedPaymentCreditPhp` as wallet credit when the proposal is denied or no active replacement flow remains.

- [ ] Update `secretaryReassignmentDisplay` tests for:
  - no proposal: “Needs reassignment”
  - pending proposal: “Awaiting client”
  - accepted proposal: assigned replacement ENP
  - denied proposal: credit remains available for future quote

- [ ] Run:

```bash
pnpm --filter web test secretary
```

Expected: secretary cancelled queue no longer implies paid ENP cancellations immediately become wallet credit.

## Task 7: End-To-End Verification Checklist

**Files:**

- No source files unless failures expose missing coverage.

- [ ] Start backend and web locally:

```bash
pnpm dev:backend
pnpm dev:web
```

- [ ] Login as a secretary assigned to a firm sub-org with uploaded logo. Verify the sidebar shows the firm/sub-org name and uploaded logo, not Quanby Legal.

- [ ] Create or seed two ENP-cancelled appointments for a covered ENP: one before the ENP sub-org join timestamp and one after. Verify only the after row appears in `/secretary/requests?view=cancelled`.

- [ ] As secretary, request ENP reassignment for the visible cancelled appointment. Verify the client receives a toast and sees the change panel on `/appointments/{id}`.

- [ ] As client, open `/upload-document/{id}` for `open`, `pending`, and `quote_sent` uploads. Verify Cancel is visible and works in the same states as the upload mini card.

- [ ] For a paid quote appointment cancelled by ENP, accept the proposed replacement. Verify the replacement appointment keeps the original schedule and price, is already confirmed/paid, and does not add wallet credit.

- [ ] Deny a paid ENP reassignment. Verify the original appointment stays cancelled and the paid amount becomes future-use credit.

- [ ] Run final quality gates:

```bash
pnpm lint
pnpm typecheck
pnpm --filter backend test
```

Expected: lint, typecheck, and backend tests pass.

## Recommended Flow

The better product flow is:

1. ENP cancels a paid appointment.
2. The appointment enters “Needs reassignment” for the secretary, but the paid quote is held on the original appointment.
3. Secretary proposes a replacement ENP from the same sub-org.
4. Client gets a toast and reviews the replacement.
5. If client accepts, create a replacement appointment with the same schedule and price, transfer the payment intent to it, and mark it confirmed.
6. If client denies, keep the original appointment cancelled and release the paid amount to wallet credit.

This avoids making the client pay twice or manually reuse wallet credit when the only intended change is the ENP.

## Open Decision

Resolved by user clarification: use the ENP’s sub-org join date. For this implementation, use `enp_profiles.sub_org_joined_at`; a full membership history table can be added later if ENPs need to move between sub-orgs while preserving prior membership periods.
