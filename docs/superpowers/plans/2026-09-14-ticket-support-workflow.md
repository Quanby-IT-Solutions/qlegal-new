# Ticket Support Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add categorized ticket identifiers, status-update emails, ticket-aware support messages, client/admin navigation, and ticket analytics.

**Architecture:** Keep `tickets.id` as the internal immutable primary key and derive a stable public `ticketCode` such as `AUTH-1-TICKET` from an immutable category and the global ticket id. Store an optional `ticketId` on direct messages so links are structured data instead of text parsing. Build analytics from authenticated tickets and the existing direct-message/audit-event tables so no pre-aggregated analytics table is needed initially.

**Tech Stack:** NestJS, oRPC contracts, Zod, Drizzle/PostgreSQL, Next.js App Router, TanStack Query, shadcn/ui, existing transactional email adapters, Jest/Vitest.

**Spec:** User request in this conversation: ticket status emails, client message redirect, ticket categories and codes, client/superadmin analytics, and clickable ticket links in sent superadmin messages.

## Global Constraints

- Use the existing `@repo/contracts`, `@repo/db`, NestJS, and TanStack Query patterns.
- Use the existing numeric ticket id as the globally unique number; do not create category-specific counters in the first version.
- Category is selected at submission and is immutable after creation; the code is derived from the category code and id.
- Only a superadmin may attach a `ticketId` to a direct message, and the ticket must belong to the message recipient.
- Status email delivery is best-effort after the database update and audit event succeed; an email provider failure must not roll back the status change.
- This feature is scoped to signed-in users. Leave the legacy anonymous `POST /tickets` behavior backward-compatible; do not require the new category, send the new status email, or expose analytics/message links for anonymous records.
- Date-range analytics use an inclusive start and exclusive end boundary and return ISO timestamps/dates.

## File Map

- Modify `packages/db/src/schema.ts` and add a Drizzle migration for `tickets.category` and `dm_messages.ticket_id`.
- Modify `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`, `tickets.contract.ts`, admin schemas/contracts, and messages schemas/contracts.
- Create `packages/contracts/src/modules/v1/tickets/ticket-code.ts` for category metadata and `formatTicketCode`.
- Modify `apps/backend/src/modules/v1/tickets/tickets.service.ts`, `tickets.controller.ts`, `apps/backend/src/modules/v1/admin/admin.service.ts`, and `admin.controller.ts`.
- Modify `apps/backend/src/modules/v1/messages/messages.service.ts` and `messages.controller.ts`.
- Modify `apps/backend/src/services/email/email-adapter.ts`, `transactional-templates.ts`, `resend-email.adapter.ts`, and `smtp-email.adapter.ts`.
- Modify ticket submission/detail/table components, admin ticket components/hooks, message hooks/context/chat bubbles, and the appropriate client/admin routes/navigation.
- Add or extend adjacent backend and frontend tests for every new contract, formatter, permission rule, email, navigation state, and analytics calculation.

### Task 1: Add ticket categories and stable ticket codes

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/20260914150000_ticket_categories_and_message_links/migration.sql`
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`
- Create: `packages/contracts/src/modules/v1/tickets/ticket-code.ts`
- Modify: `packages/contracts/src/index.ts`
- Test: `packages/contracts/src/modules/v1/tickets/tickets.schema.test.ts`, plus `ticket-code.test.ts`

- [ ] Add `TicketCategorySchema` with these values and display metadata: `auth` (`AUTH`), `appointment` (`APPT`), `document` (`DOC`), `payment` (`PAY`), `kyc` (`KYC`), `technical` (`TECH`), `account` (`ACCT`), `messaging` (`MSG`), `legal` (`LEGAL`), and `other` (`OTHER`).
- [ ] Add a non-null `tickets.category` column defaulting existing and new rows to `other`.
- [ ] Implement and export `formatTicketCode(category, id): string`, returning `${metadata.code}-${id}-TICKET`; assert examples such as `formatTicketCode("auth", 1) === "AUTH-1-TICKET"`.
- [ ] Add `ticketCode` and `category` to client/admin ticket output schemas. Keep the legacy public `CreateTicketSchema` category-optional with a default of `other`, and add a required `CreateMyTicketSchema` for authenticated submissions.
- [ ] Run the contract and formatter tests, then run the migration against a disposable database.
- [ ] Commit as `feat(tickets): add categorized ticket codes`.

### Task 2: Persist and display categories throughout authenticated ticket submission

**Files:**
- Modify: `apps/backend/src/modules/v1/tickets/tickets.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/web/features/tickets/components/submit-ticket-dialog.tsx`
- Modify: `apps/web/features/tickets/components/user-ticket-table.tsx`
- Modify: `apps/web/features/tickets/components/user-ticket-detail.tsx`
- Modify: `apps/web/features/admin/components/admin-tickets-content.tsx`
- Modify: `apps/web/features/admin/components/admin-ticket-detail-content.tsx`
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Test: ticket service/schema tests and `apps/web/features/tickets/components/submit-ticket-content.test.ts`

- [ ] Wire `submitMine` to `CreateMyTicketSchema` and the legacy anonymous `submit` route to the backward-compatible `CreateTicketSchema`.
- [ ] Save `payload.category` in the authenticated submission path and derive `ticketCode` in `toTicket`/`toAdminTicket`; map legacy rows without a category to `other`.
- [ ] Add a required category dropdown before subject in the client form, with a clear `Other` option and accessible labels.
- [ ] Show the code and category in client and admin lists/details; retain the numeric id only for internal URLs and compatibility where needed.
- [ ] Add admin category filtering and search by `ticketCode`.
- [ ] Support `/submit-ticket?ticketId=<id>` deep links so email and message links select the requested client-owned ticket after loading, without bypassing `getMine` authorization.
- [ ] Test validation, default/backfilled category behavior, code rendering, category filtering, and invalid/foreign deep-link ids.
- [ ] Commit as `feat(tickets): expose category and ticket code`.

### Task 3: Email signed-in clients when a superadmin changes ticket status

**Files:**
- Modify: `apps/backend/src/services/email/email-adapter.ts`
- Modify: `apps/backend/src/services/email/transactional-templates.ts`
- Modify: `apps/backend/src/services/email/resend-email.adapter.ts`
- Modify: `apps/backend/src/services/email/smtp-email.adapter.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Test: `apps/backend/src/services/email/transactional-templates.spec.ts` and admin service tests

- [ ] Add the `ticket_status_updated` transactional template and subject mapping.
- [ ] Render both text and HTML containing the ticket code, subject, category, previous status, new status, and a `View ticket` CTA to `/submit-ticket?ticketId=<id>`.
- [ ] Build the CTA from the configured public app URL and `/submit-ticket?ticketId=<id>`; escape all inserted values in HTML.
- [ ] In `updateTicketStatus`, return early without email when the status is unchanged; otherwise persist the update and audit event first, then call `sendTransactional(ticket.email, "ticket_status_updated", vars)`.
- [ ] Send this new email only when `authorId` is present; leave status updates for legacy anonymous records unchanged for now.
- [ ] Catch and log email failures with the ticket id/code while returning the successful status update to the caller.
- [ ] Test status transitions, no-op updates, authenticated-only delivery, HTML escaping, and provider failure behavior.
- [ ] Commit as `feat(tickets): email status updates`.

### Task 4: Link direct messages to tickets securely

**Files:**
- Modify: `packages/db/src/schema.ts`
- Modify: the migration from Task 1 or add a follow-up migration if it has already shipped
- Modify: `packages/contracts/src/modules/v1/messages/messages.schema.ts`, `messages.contract.ts`
- Modify: `apps/backend/src/modules/v1/messages/messages.service.ts`
- Modify: `apps/backend/src/modules/v1/messages/messages.controller.ts`
- Modify: `apps/web/features/messages/api/messages.hooks.ts`
- Modify: `apps/web/features/messages/context/messages-context.tsx`
- Test: messages service/controller tests and messages hook/context tests

- [ ] Add nullable `dm_messages.ticket_id` referencing `tickets.id` with `onDelete: set null`.
- [ ] Add optional `ticketId` to `SendMessageSchema`; add nullable `ticketId` and `ticketCode` to `MessageSchema`.
- [ ] When `ticketId` is supplied, require the sender to be a superadmin, load the ticket, require `ticket.authorId` to equal the conversation’s peer, and reject mismatches with a `FORBIDDEN`/`BAD_REQUEST` oRPC error.
- [ ] Persist the link and return it from both send and paginated message reads. Include `ticketCode` by joining/loading the ticket, never by trusting client-supplied display text.
- [ ] Preserve unlinked ordinary messages and existing file/content-filter behavior.
- [ ] Pass the ticket id from the existing admin ticket-to-message handoff through `MessagesContext` to the first superadmin text message sent from that flow, then clear the pending ticket context after success.
- [ ] Test authorized links, unauthorized sender/recipient mismatch, deleted-ticket behavior, pagination output, and ordinary messages without links.
- [ ] Commit as `feat(messages): associate support messages with tickets`.

### Task 5: Add client and superadmin ticket-message navigation

**Files:**
- Modify: `apps/web/features/messages/components/messages-chat-area.tsx`
- Modify: `apps/web/features/admin/components/admin-ticket-detail-content.tsx`
- Modify: `apps/web/features/tickets/components/user-ticket-detail.tsx`
- Modify: `apps/web/features/tickets/api/tickets.hooks.ts`
- Modify: `apps/backend/src/modules/v1/tickets/tickets.service.ts`
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`
- Test: message bubble, user ticket detail, and admin ticket detail tests

- [ ] Extend authenticated ticket detail output with `supportConversationId`, `hasSupportMessage`, and `lastSupportMessageAt`, computed from linked messages sent by a support/superadmin account.
- [ ] Add a client-side `Message support` button only when `hasSupportMessage` is true and a conversation id is available; navigate to `/messages?conversation=<id>`.
- [ ] Keep the button absent for tickets with no support reply, anonymous tickets, or inaccessible conversations.
- [ ] Render a compact `ticketCode` link in each linked message bubble. In admin views it routes to `/admin/tickets/<id>`; in client views it routes to `/submit-ticket?ticketId=<id>`. Use `next/link` and preserve normal message text/linkification.
- [ ] Ensure sending from the admin ticket handoff still redirects to `/admin/messages`, while clicking the linked code later returns to the ticket detail.
- [ ] Test the button visibility, both role-specific destinations, optimistic/send failure behavior, and keyboard/accessibility semantics.
- [ ] Commit as `feat(tickets): link support messages to ticket details`.

### Task 6: Add ticket analytics API and definitions

**Files:**
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.schema.ts` and `tickets.contract.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts` and `admin.contract.ts`
- Modify: `apps/backend/src/modules/v1/tickets/tickets.service.ts` and `tickets.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts` and `admin.controller.ts`
- Test: contract schema tests and service analytics tests

- [ ] Define a shared date-range input and response shapes for totals, status/category breakdowns, daily trend, and response/resolution timing.
- [ ] Add authenticated `ticket.analyticsMine` and superadmin `admin.ticketAnalytics` endpoints with bounded date ranges and optional category/status filters.
- [ ] Define client metrics as total submitted, open, in progress, resolved/closed, category breakdown, status breakdown, and submission trend for the current user only.
- [ ] Define admin metrics over authenticated tickets (`authorId is not null`) as submitted, unread, open, resolved, closed, response rate, average time to first support message, average time to resolution, category/status breakdowns, and daily submitted/resolved trend.
- [ ] Compute first response from the earliest linked support message and resolution from the first status audit transition to `resolved` or `closed`; exclude incomplete durations from averages rather than treating them as zero.
- [ ] Enforce authorization and tenant scope at the controller/service boundary and test empty ranges, boundary timestamps, mixed categories, unresolved tickets, and cross-user access.
- [ ] Commit as `feat(tickets): add client and admin analytics APIs`.

### Task 7: Build analytics surfaces

**Files:**
- Create: `apps/web/features/tickets/components/ticket-analytics-summary.tsx`
- Modify: `apps/web/features/tickets/components/submit-ticket-content.tsx`
- Create: `apps/web/features/admin/api/admin-ticket-analytics.hooks.ts`
- Create: `apps/web/features/admin/components/admin-ticket-analytics-content.tsx`
- Create: `apps/web/app/(admin)/admin/ticket-analytics/page.tsx`
- Modify: admin navigation configuration/component
- Test: client analytics and admin analytics component tests

- [ ] Add client summary cards above the ticket list: total, active, awaiting support, and resolved/closed, with category/status distribution and a simple trend.
- [ ] Add a superadmin analytics page with date presets/custom range, KPI cards, status/category charts or accessible tables, response/resolution metrics, and a recent-volume trend.
- [ ] Show loading, empty, invalid-range, and API-error states without hiding the rest of the ticket workflow.
- [ ] Use accessible table equivalents or labels for charts and keep category colors/status colors consistent with existing ticket UI.
- [ ] Add the page to superadmin navigation and verify it is not exposed to client routes.
- [ ] Commit as `feat(admin): add ticket analytics dashboards`.

### Task 8: Regression verification and rollout

**Files:**
- Modify adjacent tests only where the new required category/message fields require fixtures to be updated.
- Review: `packages/db/drizzle.config.ts`, deployment migration workflow, and relevant environment/example docs if a new setting is introduced.

- [ ] Run contract/schema tests, backend ticket/admin/messages/email tests, and frontend ticket/messages/analytics tests.
- [ ] Run `pnpm format:fix`, `pnpm lint`, `pnpm typecheck`, and the full `pnpm test` suite.
- [ ] Apply the migration to a database containing old tickets and verify every old row has `category = other`, every code is stable, and no message link breaks existing conversations.
- [ ] Exercise the end-to-end flow: submit categorized ticket → admin changes status → client receives status email → admin sends linked message → client sees `Message support` → both roles can click the ticket code to their authorized ticket page.
- [ ] Review email logs for provider failures and confirm status updates remain successful when email delivery is unavailable.
- [ ] Commit as `test(tickets): verify support workflow rollout` if fixture/test-only changes are required.

## Self-Review Checklist

- Ticket status emails for signed-in users, category dropdowns, stable identifiers, client redirect button, message-bubble hyperlinking, client analytics, and superadmin analytics each have explicit implementation tasks.
- Existing ticket numeric ids remain valid for database access and routes; the new public code is additive.
- Message-ticket linking is authorized server-side and does not depend on parsing arbitrary message text.
- Legacy anonymous ticket handling remains backward-compatible and outside this feature scope.
- Every task has named files, tests, expected behavior, and an independent commit boundary.
