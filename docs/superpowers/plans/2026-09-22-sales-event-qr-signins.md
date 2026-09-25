# Sales Event QR Sign-Ins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let sales users create events, generate a QR sign-in link for each event, and view event-level counts and charts for users who signed in through that QR.

**Architecture:** Add a sales-owned event module with a separate opaque QR token table and an event sign-in fact table. The QR route is public but records attendance only after Better Auth resolves a real user session; unauthenticated scanners are sent to the existing QLegal sign-in page at `https://stg-qlegal.quanbyit.com/login?intent=signin` with the event route preserved as the return target. Sales dashboards read aggregated stats from the backend rather than calculating attendance from client state.

**Tech Stack:** Drizzle ORM/PostgreSQL, oRPC contracts with Zod, NestJS, Better Auth, Next.js 16 App Router, TanStack Query, Tailwind/shadcn, Recharts or the existing charting utility if one is already installed, Jest/Vitest and Testing Library.

**Spec:** User request in conversation on 2026-09-22: sales can create an event, generate a QR, display created events in the sales page, and see summaries/graphs showing how many users signed in through that event QR.

## Global Constraints

- Use `pnpm`; do not use npm or yarn.
- Follow oRPC contract-first flow in `@repo/contracts`.
- Store only opaque QR token hashes in the database; never store the raw QR secret after generation.
- A user counts once per event by default; repeated scans update scan metadata but do not inflate the unique signed-in count.
- QR sign-in must require a real authenticated user session before recording `event_sign_ins`.
- Unauthenticated QR scanners must use the existing sign-in page: `https://stg-qlegal.quanbyit.com/login?intent=signin`; do not create a separate event-specific sign-in screen.
- The public event route must append or otherwise preserve the scanned route as the post-login return destination, for example `/event/[token]`, without exposing the token to third-party analytics.
- Sales role is the primary operator; `super_admin` may read/manage for oversight where existing sales APIs allow it.
- Do not create barrel files inside `apps/`.
- Co-locate app-only types with the components/services that use them.
- Customer-facing token routes must not be included in `sitemap.ts`.

## Review Focus

- A user scans the same QR many times or across devices; unique attendee count remains one, while `scanCount`/`lastSeenAt` update.
- An unauthenticated scanner is sent to `https://stg-qlegal.quanbyit.com/login?intent=signin`, returns to the scanned event route after successful sign-in, and the sign-in is recorded once.
- A disabled, archived, expired, or invalid event QR does not record sign-ins and does not leak internal IDs.
- A non-sales user attempts to create/read event analytics; authorization rejects the request.
- A QR token is copied into logs, analytics, errors, or query keys; the app displays only the public URL/QR image and never exposes token hashes.

---

## Current Code Map

- Sales shell and role guard: `apps/web/app/(sales)/layout.tsx`, `apps/web/features/navigation/nav-config.ts`, `apps/web/features/sales/components/sales-forbidden.tsx`.
- Sales entry route: `apps/web/app/(sales)/sales/page.tsx` redirects to `/sales/leads`.
- Sales API pattern: `packages/contracts/src/modules/v1/sales-leads/*`, `apps/backend/src/modules/v1/sales-leads/*`.
- Contract registration: `packages/contracts/src/modules/v1/v1.contract.ts`.
- Backend module registration: `apps/backend/src/modules/v1/v1.module.ts`.
- Database schema: `packages/db/src/schema.ts`.
- Auth/session patterns: `apps/web/services/better-auth/*`, `apps/backend/src/common/session/*`, Better Auth `users`/`sessions` in `packages/db/src/schema.ts`.
- Existing QR UI examples: `apps/web/features/enp-client-invite/components/enp-client-invite-sidebar-qr.tsx`, `apps/web/features/firm-client-invite/components/firm-client-invite-qr-card.tsx`.

## File Structure

- Modify `packages/db/src/schema.ts`: add `salesEvents`, `salesEventQrCodes`, and `salesEventSignIns` tables plus relations/schema registration.
- Create `packages/db/src/migrations/20260922090000_sales_event_qr_signins/migration.sql`: create event, QR, and sign-in tables with indexes and uniqueness constraints.
- Create `packages/contracts/src/modules/v1/sales-events/sales-events.schema.ts`: Zod schemas for events, QR outputs, public sign-in, and analytics.
- Create `packages/contracts/src/modules/v1/sales-events/sales-events.contract.ts`: sales management and public sign-in endpoints.
- Modify `packages/contracts/src/modules/v1/v1.contract.ts`: register `salesEvent`.
- Create `apps/backend/src/modules/v1/sales-events/sales-events.module.ts`.
- Create `apps/backend/src/modules/v1/sales-events/sales-events.controller.ts`.
- Create `apps/backend/src/modules/v1/sales-events/sales-events.service.ts`.
- Create `apps/backend/src/modules/v1/sales-events/lib/event-qr-token.ts`: token generation/hash helpers.
- Modify `apps/backend/src/modules/v1/v1.module.ts`: import `SalesEventsModule`.
- Create `apps/web/features/sales-events/api/sales-events.hooks.ts`.
- Create `apps/web/features/sales-events/components/sales-events-content.tsx`.
- Create `apps/web/features/sales-events/components/sales-event-detail-content.tsx`.
- Create `apps/web/features/sales-events/components/event-qr-card.tsx`.
- Create `apps/web/features/sales-events/components/event-analytics-cards.tsx`.
- Create `apps/web/features/sales-events/components/event-sign-in-chart.tsx`.
- Create `apps/web/features/sales-events/components/event-sign-in-gate.tsx`.
- Create `apps/web/app/(sales)/sales/events/page.tsx`.
- Create `apps/web/app/(sales)/sales/events/[id]/page.tsx`.
- Create `apps/web/app/(public)/event/[token]/page.tsx`.
- Modify `apps/web/features/navigation/nav-config.ts`: add sales nav item for Events.
- Add focused tests beside new backend, contracts, and web files.

## Data Model

- `sales_events`
  - `id text primary key default gen_random_uuid()::text`
  - `name text not null`
  - `description text`
  - `location text`
  - `starts_at timestamp`
  - `ends_at timestamp`
  - `status text not null default 'draft'` with app type `"draft" | "active" | "ended" | "archived"`
  - `created_by_user_id text not null references users(id)`
  - `updated_by_user_id text references users(id)`
  - `created_at`, `updated_at`

- `sales_event_qr_codes`
  - `id text primary key default gen_random_uuid()::text`
  - `event_id text not null references sales_events(id) on delete cascade`
  - `token_hash text not null unique`
  - `created_by_user_id text not null references users(id)`
  - `revoked_at timestamp`
  - `expires_at timestamp`
  - `created_at`, `updated_at`
  - Index active QR by `event_id` where `revoked_at is null`

- `sales_event_sign_ins`
  - `id text primary key default gen_random_uuid()::text`
  - `event_id text not null references sales_events(id) on delete cascade`
  - `qr_code_id text not null references sales_event_qr_codes(id)`
  - `user_id text not null references users(id)`
  - `first_signed_in_at timestamp not null default now()`
  - `last_seen_at timestamp not null default now()`
  - `scan_count integer not null default 1`
  - `first_ip_address text`, `last_ip_address text`, `first_user_agent text`, `last_user_agent text`
  - Unique index on `(event_id, user_id)`
  - Indexes on `event_id`, `user_id`, `first_signed_in_at`

## API Contract

- `salesEvent.list`: `GET /sales-events`, sales/superadmin, returns event rows with `uniqueSignIns`, `scanCount`, and active QR status.
- `salesEvent.get`: `GET /sales-events/{id}`, sales/superadmin, returns event detail, QR state, and summary stats.
- `salesEvent.create`: `POST /sales-events`, sales/superadmin, creates an event.
- `salesEvent.update`: `PATCH /sales-events/{id}`, sales/superadmin, edits metadata/status.
- `salesEvent.createQr`: `POST /sales-events/{id}/qr`, sales/superadmin, revokes previous active QR and returns one-time public URL for the new QR.
- `salesEvent.revokeQr`: `POST /sales-events/{id}/qr/revoke`, sales/superadmin.
- `salesEvent.stats`: `GET /sales-events/{id}/stats`, sales/superadmin, returns summary cards and time buckets.
- `salesEvent.resolvePublic`: `GET /sales-events/qr/{token}`, anonymous, returns sanitized event name/status and whether auth is required.
- `salesEvent.signInPublic`: `POST /sales-events/qr/{token}/sign-in`, authenticated, records or updates the unique event sign-in for the session user.

## Task 1: Add Database Tables

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/20260922090000_sales_event_qr_signins/migration.sql`

**Interfaces:**
- Produces `salesEvents`, `salesEventQrCodes`, and `salesEventSignIns` tables importable from `@repo/db/schema`.

- [ ] Add the three Drizzle table definitions using `createTable`.
- [ ] Add relation entries so events have QR codes and sign-ins, QR codes belong to events, and sign-ins belong to events/users.
- [ ] Add the SQL migration with the uniqueness and lookup indexes listed in Data Model.
- [ ] Run `pnpm db:generate` if the repo expects generated migrations, then inspect generated SQL against this plan.
- [ ] Run `pnpm typecheck` or the package-specific typecheck target and fix schema export/type errors.
- [ ] Commit with `feat: add sales event sign-in schema`.

## Task 2: Add Contracts

**Files:**
- Create: `packages/contracts/src/modules/v1/sales-events/sales-events.schema.ts`
- Create: `packages/contracts/src/modules/v1/sales-events/sales-events.contract.ts`
- Modify: `packages/contracts/src/modules/v1/v1.contract.ts`
- Test: `packages/contracts/src/modules/v1/sales-events/sales-events.schema.test.ts`

**Interfaces:**
- Produces `salesEventContract` registered as `v1.salesEvent`.

- [ ] Define `SalesEventStatusSchema = z.enum(["draft", "active", "ended", "archived"])`.
- [ ] Define create/update schemas with `name` required, optional `description`, `location`, `startsAt`, `endsAt`, and status transition fields.
- [ ] Define output schemas for list rows, detail rows, QR metadata, one-time QR URL output, public resolve output, sign-in result, summary stats, and time buckets.
- [ ] Add contract routes matching the API Contract section, marking only public resolve as anonymous and sign-in as session-required.
- [ ] Add schema tests for blank names, invalid date ordering, invalid token format, and time bucket output.
- [ ] Register `salesEvent` in `V1Contract` and `v1Contract`.
- [ ] Run `pnpm --filter @repo/contracts test` and `pnpm typecheck`.
- [ ] Commit with `feat: add sales event contracts`.

## Task 3: Implement Backend Event Service

**Files:**
- Create: `apps/backend/src/modules/v1/sales-events/lib/event-qr-token.ts`
- Create: `apps/backend/src/modules/v1/sales-events/sales-events.service.ts`
- Test: `apps/backend/src/modules/v1/sales-events/sales-events.service.spec.ts`

**Interfaces:**
- Produces methods `list`, `get`, `create`, `update`, `createQr`, `revokeQr`, `resolvePublic`, `signInPublic`, and `stats`.

- [ ] Implement token helper with `generateEventQrToken(): string` using Node crypto random bytes and `hashEventQrToken(token: string): string` using SHA-256 hex.
- [ ] Write service tests for QR raw token not being stored, previous active QR revocation, and token hash lookup.
- [ ] Implement create/update/list/get with sales actor IDs and event status checks.
- [ ] Implement `createQr` to create one active QR at a time and return `{ url, qrCodeId, expiresAt }` using the configured public web base URL.
- [ ] Implement `resolvePublic` to return only sanitized event display data for active, non-revoked, non-expired QR codes.
- [ ] Implement `signInPublic` with an upsert on `(eventId, userId)`: first scan inserts, later scans increment `scanCount` and update `lastSeenAt`.
- [ ] Implement `stats` with unique count, total scan count, today count, last 24h count, and hourly/daily buckets based on event duration.
- [ ] Add tests for duplicate scans, invalid/expired/revoked token, archived event, and stats aggregation.
- [ ] Run `pnpm --filter backend test -- sales-events.service.spec.ts`.
- [ ] Commit with `feat: implement sales event service`.

## Task 4: Add Backend Controller and Module

**Files:**
- Create: `apps/backend/src/modules/v1/sales-events/sales-events.controller.ts`
- Create: `apps/backend/src/modules/v1/sales-events/sales-events.module.ts`
- Modify: `apps/backend/src/modules/v1/v1.module.ts`
- Test: `apps/backend/src/modules/v1/sales-events/sales-events.controller.spec.ts`

**Interfaces:**
- oRPC handlers bind `v1.salesEvent.*` routes to the service.

- [ ] Add controller handlers using `@Implement(v1.salesEvent.*)` and `implement(...).handler(...)`.
- [ ] Use the existing session/user context pattern for sales-only endpoints.
- [ ] Allow anonymous access only to `resolvePublic`; require a session for `signInPublic`.
- [ ] Reject non-sales/non-superadmin actors for management routes.
- [ ] Add controller tests covering role rejection, anonymous resolve, authenticated sign-in, and handler input passthrough.
- [ ] Import `SalesEventsModule` in `V1Module`.
- [ ] Run `pnpm --filter backend test -- sales-events.controller.spec.ts`.
- [ ] Commit with `feat: expose sales event endpoints`.

## Task 5: Build Sales Event List and Create Flow

**Files:**
- Create: `apps/web/features/sales-events/api/sales-events.hooks.ts`
- Create: `apps/web/features/sales-events/components/sales-events-content.tsx`
- Create: `apps/web/app/(sales)/sales/events/page.tsx`
- Modify: `apps/web/features/navigation/nav-config.ts`
- Test: `apps/web/features/sales-events/components/sales-events-content.test.tsx`

**Interfaces:**
- Sales page uses `orpc.salesEvent.*` query and mutation hooks.

- [ ] Add query hooks for list/detail/stats and mutations for create/update/create QR/revoke QR/sign-in.
- [ ] Add a sales navigation item: `{ label: "Events", href: "/sales/events" as Route }`.
- [ ] Create a thin App Router page that renders `SalesEventsContent`.
- [ ] Build an event creation dialog/form with name, description, location, start/end date, and initial status.
- [ ] Render created events as a dense sales console table/card list with status, date, location, unique sign-ins, total scans, active QR status, and detail link.
- [ ] Invalidate sales event list queries after create/update.
- [ ] Add tests for successful create, validation errors, empty state, and event list rendering.
- [ ] Run the web test target for this component.
- [ ] Commit with `feat: add sales events page`.

## Task 6: Build Event Detail, QR Generation, and Analytics

**Files:**
- Create: `apps/web/features/sales-events/components/sales-event-detail-content.tsx`
- Create: `apps/web/features/sales-events/components/event-qr-card.tsx`
- Create: `apps/web/features/sales-events/components/event-analytics-cards.tsx`
- Create: `apps/web/features/sales-events/components/event-sign-in-chart.tsx`
- Create: `apps/web/app/(sales)/sales/events/[id]/page.tsx`
- Test: `apps/web/features/sales-events/components/sales-event-detail-content.test.tsx`

**Interfaces:**
- Event detail consumes event detail, stats, and QR mutation hooks.

- [ ] Create a thin detail route page that passes the route `id` to `SalesEventDetailContent`.
- [ ] Show event metadata, status controls, and created/updated audit timestamps.
- [ ] Add QR generation button that displays the returned public URL and QR image after success.
- [ ] Add copy-link and download-QR actions; do not persist the raw URL anywhere client-side beyond current state/query response.
- [ ] Add revoke QR and regenerate QR actions with clear disabled states for archived/submitted/ended cases.
- [ ] Add summary cards for unique sign-ins, total scans, today sign-ins, last 24h sign-ins, and conversion from scans to unique users.
- [ ] Add a chart for sign-ins by time bucket using the existing chart library if present; otherwise add Recharts only if the package already exists or after explicit dependency approval.
- [ ] Add tests for QR generation, revoke/regenerate UI, cards, and chart empty state.
- [ ] Run the targeted web test.
- [ ] Commit with `feat: add event QR analytics UI`.

## Task 7: Build Public QR Sign-In Route

**Files:**
- Create: `apps/web/app/(public)/event/[token]/page.tsx`
- Create: `apps/web/features/sales-events/components/event-sign-in-gate.tsx`
- Test: `apps/web/features/sales-events/components/event-sign-in-gate.test.tsx`

**Interfaces:**
- The route receives only `{ token: string }`, resolves public event data, and records attendance only after auth.

- [ ] Resolve the token on page load and show invalid/expired/revoked/archived states without exposing internal IDs.
- [ ] If the user is unauthenticated, show the event name and a sign-in action that points to `https://stg-qlegal.quanbyit.com/login?intent=signin` and preserves the scanned route as the post-login return destination, for example by adding the app's supported return parameter with `/event/[token]`.
- [ ] After auth/session exists, call `signInPublic` exactly once for the current token and render success with event name and signed-in timestamp.
- [ ] Handle duplicate scans by showing “already signed in” success, not an error.
- [ ] Avoid sending raw token to analytics, toast text, or external logs.
- [ ] Ensure `apps/web/app/sitemap.ts` does not include `/event/[token]`.
- [ ] Add tests for the unauthenticated CTA using the existing `/login?intent=signin` destination with a preserved event return route, authenticated success, duplicate success, invalid token, and expired token.
- [ ] Run the targeted web test.
- [ ] Commit with `feat: add public event QR sign-in`.

## Task 8: Verification and Rollout

**Files:**
- Modify as needed: `docs/ops/event-qr-signins.md`

**Interfaces:**
- Produces operator notes for sales and rollback guidance.

- [ ] Add ops notes explaining event status, QR expiry/revocation, duplicate counting, and how sales should display the QR during an event.
- [ ] Run `pnpm lint`.
- [ ] Run `pnpm typecheck`.
- [ ] Run backend tests for `sales-events`.
- [ ] Run web tests for `sales-events`.
- [ ] Manually test: create event as sales, generate QR, open QR while logged out, confirm it sends the user to `https://stg-qlegal.quanbyit.com/login?intent=signin`, log in, return to the event route, confirm sign-in, rescan, confirm unique count remains one and scan count increments.
- [ ] Confirm non-sales users cannot access `/sales/events`.
- [ ] Confirm invalid/revoked/expired QR links do not record attendance.
- [ ] Commit with `docs: document sales event qr sign-ins`.

## Execution Recommendation

Use **Native** execution first. The backend and frontend tasks depend on a small set of shared contract names, and a single implementer can keep those aligned quickly. Use a fresh code-review pass after Task 8 because a mistake in counting or token handling would directly affect sales reporting.
