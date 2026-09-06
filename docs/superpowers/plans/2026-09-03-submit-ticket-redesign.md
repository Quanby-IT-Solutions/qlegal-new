# Submit Ticket Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `/submit-ticket` into a minimalist ticket dashboard with a submitted-ticket table, dialog-based submit form, ticket detail timeline, skeleton loading states, and global superadmin view/read tracking.

**Architecture:** Extend the existing ticket subsystem instead of creating a parallel support module. Store global read state directly on `tickets` with `firstViewedAt` and `firstViewedByUserId`, expose user-owned ticket list/detail endpoints through the existing `ticket` contract, and expose an admin mark-viewed mutation through the existing `admin` contract. Move `/submit-ticket` UI out of the route file into `apps/web/features/tickets/`, with client components using TanStack Query and oRPC.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui, TanStack Query, oRPC, NestJS, Drizzle ORM, PostgreSQL, Jest/Vitest.

**Spec:** User request in conversation on 2026-09-03: redesign `/submit-ticket`; use skeleton loading and minimalist design; show submitted tickets in a table; move submit form into a dialog opened by a submit ticket button; clicking a ticket displays full timeline and ticket details; timeline includes submitted and viewed events; add view status in superadmin page; color unread, in-progress, resolved, and closed rows.

## Global Constraints

- Use `pnpm`, never npm or yarn.
- Keep `apps/web/app/**/page.tsx` routing-only; business logic lives in `features/`.
- Do not create barrel files under `apps/`.
- Do not create type-only files under `apps/`; co-locate types with components/hooks.
- Use Tailwind `size-*` utilities for square dimensions.
- Use existing shadcn/ui primitives from `apps/web/core/components/ui/`.
- Use oRPC contract-first flow for new endpoints.
- Use Drizzle schema in `packages/db/src/schema.ts`; generate a migration after schema changes.
- Read status means not viewed by any superadmin. Store one global first-view event per ticket.

---

## File Structure

**Database**
- Modify `packages/db/src/schema.ts`: add nullable `firstViewedAt` and `firstViewedByUserId` columns to `tickets`; add indexes for read/status list queries.
- Create generated migration under `packages/db/src/migrations/<generated>/migration.sql`.

**Contracts**
- Modify `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`: add read fields to `TicketSchema`, user list input/result schemas, and timeline item schemas.
- Modify `packages/contracts/src/modules/v1/tickets/tickets.contract.ts`: add authenticated user ticket endpoints.
- Modify `packages/contracts/src/modules/v1/admin/admin.schema.ts`: add read fields to `AdminTicketSchema`, read-status filter, and mark-viewed input.
- Modify `packages/contracts/src/modules/v1/admin/admin.contract.ts`: add `markTicketViewed`.
- Modify contract tests in `packages/contracts/src/modules/v1/tickets/tickets.schema.test.ts` and `packages/contracts/src/modules/v1/admin/admin.schema.test.ts`.

**Backend**
- Modify `apps/backend/src/modules/v1/tickets/tickets.controller.ts`: add authenticated `listMine`, `getMine`, and authenticated submit handler for the logged-in user.
- Modify `apps/backend/src/modules/v1/tickets/tickets.service.ts`: add user-scoped list/detail methods, include `authorId` during account submit, and map read/timeline fields.
- Modify `apps/backend/src/modules/v1/admin/admin.controller.ts`: add `markTicketViewed`.
- Modify `apps/backend/src/modules/v1/admin/admin.service.ts`: map read fields, filter by read status, mark first view atomically, and include viewed audit events in ticket audit listing.
- Modify backend tests: `apps/backend/src/modules/v1/tickets/tickets.controller.spec.ts`, add `apps/backend/src/modules/v1/tickets/tickets.service.spec.ts`, and update `apps/backend/src/modules/v1/admin/admin.service.spec.ts`.

**Frontend**
- Replace logic in `apps/web/app/(site)/submit-ticket/page.tsx` with a thin route wrapper importing `SubmitTicketContent`.
- Create `apps/web/features/tickets/api/tickets.hooks.ts`: user ticket query/mutation hooks.
- Create `apps/web/features/tickets/components/submit-ticket-content.tsx`: page shell, table/detail layout, dialog state.
- Create `apps/web/features/tickets/components/submit-ticket-dialog.tsx`: dialog form.
- Create `apps/web/features/tickets/components/user-ticket-table.tsx`: submitted tickets table with row coloring.
- Create `apps/web/features/tickets/components/user-ticket-detail.tsx`: selected ticket details and timeline.
- Modify `apps/web/features/admin/api/admin.hooks.ts`: add mark-viewed mutation and read-status cache invalidation.
- Modify `apps/web/features/admin/components/admin-tickets-content.tsx`: add unread/read filter, row coloring, and mark-viewed behavior when View is clicked.
- Modify `apps/web/features/admin/components/admin-ticket-detail-content.tsx`: mark viewed on detail load and render viewed timeline item.

---

## Task 1: Database Read State

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<generated>/migration.sql`
- Generated: `packages/db/src/migrations/<generated>/snapshot.json`

**Interfaces:**
- Produces: `tickets.firstViewedAt: Date | null`
- Produces: `tickets.firstViewedByUserId: string | null`
- Consumes: existing `tickets`, `users`, and Drizzle migration workflow.

- [ ] **Step 1: Add failing schema expectation**

Run this inspection before editing:

```bash
rg "firstViewedAt|first_viewed_at|firstViewedByUserId|first_viewed_by_user_id" packages/db/src/schema.ts
```

Expected: no matches.

- [ ] **Step 2: Update `tickets` table**

In `packages/db/src/schema.ts`, change the `tickets` declaration from the current two-argument form to a three-argument form with read columns and indexes:

```ts
export const tickets = createTable(
	"tickets",
	t => ({
		id: t.serial("id").primaryKey(),
		name: t.text("name").notNull(),
		email: t.text("email").notNull(),
		subject: t.text("subject").notNull(),
		priority: t
			.text("priority")
			.notNull()
			.default("medium")
			.$type<"low" | "medium" | "high" | "urgent">(),
		concern: t.text("concern").notNull(),
		status: t
			.text("status")
			.notNull()
			.default("received")
			.$type<"received" | "in_progress" | "resolved" | "closed">(),
		authorId: t.text("author_id").references(() => users.id, { onDelete: "set null" }),
		firstViewedAt: t.timestamp("first_viewed_at"),
		firstViewedByUserId: t
			.text("first_viewed_by_user_id")
			.references(() => users.id, { onDelete: "set null" }),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		index("tickets_author_created_at_idx").on(t.authorId, t.createdAt),
		index("tickets_status_created_at_idx").on(t.status, t.createdAt),
		index("tickets_first_viewed_at_idx").on(t.firstViewedAt),
	]
)
```

- [ ] **Step 3: Generate migration**

Run:

```bash
pnpm db:generate
```

Expected: a new migration adds `first_viewed_at`, `first_viewed_by_user_id`, a foreign key to `users(id)`, and the three indexes.

- [ ] **Step 4: Verify generated SQL**

Run:

```bash
rg "first_viewed_at|first_viewed_by_user_id|tickets_author_created_at_idx|tickets_status_created_at_idx|tickets_first_viewed_at_idx" packages/db/src/migrations
```

Expected: matches in the newest migration.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "feat: add ticket read state"
```

---

## Task 2: Ticket Contracts For User Dashboard

**Files:**
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.contract.ts`
- Modify: `packages/contracts/src/modules/v1/tickets/tickets.schema.test.ts`

**Interfaces:**
- Produces: `TicketSchema` with `firstViewedAt`, `firstViewedByUserId`, and `isUnread`.
- Produces: `TicketTimelineItemSchema`.
- Produces: `ListMyTicketsInputSchema`, `ListMyTicketsResultSchema`.
- Produces endpoints:
  - `ticket.listMine` -> `GET /tickets/mine`
  - `ticket.getMine` -> `GET /tickets/mine/{id}`
  - `ticket.submitMine` -> `POST /tickets/mine`
- Consumes: existing `CreateTicketSchema`, `TicketIdSchema`, `TicketStatusSchema`.

- [ ] **Step 1: Add schema tests**

Append tests to `packages/contracts/src/modules/v1/tickets/tickets.schema.test.ts`:

```ts
import {
	ListMyTicketsInputSchema,
	TicketSchema,
	TicketTimelineItemSchema,
} from "./tickets.schema.js"

it("parses read state on a ticket", () => {
	const result = TicketSchema.safeParse({
		id: 12,
		name: "Ada Lovelace",
		email: "ada@example.test",
		subject: "Document question",
		priority: "medium",
		concern: "Please check my document.",
		status: "received",
		authorId: "user_123",
		firstViewedAt: null,
		firstViewedByUserId: null,
		isUnread: true,
		createdAt: "2026-09-03T01:00:00.000Z",
		updatedAt: "2026-09-03T01:00:00.000Z",
	})

	expect(result.success).toBe(true)
})

it("defaults my ticket pagination", () => {
	const result = ListMyTicketsInputSchema.parse({})

	expect(result).toEqual({ limit: 20, offset: 0 })
})

it("parses submitted, viewed, and status timeline items", () => {
	const result = TicketTimelineItemSchema.array().safeParse([
		{
			type: "submitted",
			label: "Ticket submitted",
			occurredAt: "2026-09-03T01:00:00.000Z",
		},
		{
			type: "viewed",
			label: "Viewed by support",
			occurredAt: "2026-09-03T02:00:00.000Z",
			actorUserId: "admin_1",
		},
		{
			type: "status",
			label: "Status set to In progress",
			occurredAt: "2026-09-03T03:00:00.000Z",
			from: "received",
			to: "in_progress",
		},
	])

	expect(result.success).toBe(true)
})
```

- [ ] **Step 2: Run failing contract tests**

```bash
pnpm --filter @repo/contracts test -- tickets.schema.test.ts
```

Expected: FAIL because the schemas do not exist yet.

- [ ] **Step 3: Extend ticket schemas**

Add these exports to `packages/contracts/src/modules/v1/tickets/tickets.schema.ts`:

```ts
export const TicketTimelineItemSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("submitted"),
		label: z.string(),
		occurredAt: z.string(),
	}),
	z.object({
		type: z.literal("viewed"),
		label: z.string(),
		occurredAt: z.string(),
		actorUserId: z.string().nullable(),
	}),
	z.object({
		type: z.literal("status"),
		label: z.string(),
		occurredAt: z.string(),
		from: TicketStatusSchema.nullable(),
		to: TicketStatusSchema,
	}),
])

export const ListMyTicketsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).optional().default(20),
	offset: z.coerce.number().int().min(0).optional().default(0),
	status: TicketStatusSchema.optional(),
})

export const ListMyTicketsResultSchema = z.object({
	items: z.array(TicketSchema),
	total: z.number().int().nonnegative(),
})

export type Ticket = z.infer<typeof TicketSchema>
export type CreateTicketInput = z.infer<typeof CreateTicketSchema>
export type ListMyTicketsInput = z.infer<typeof ListMyTicketsInputSchema>
export type ListMyTicketsResult = z.infer<typeof ListMyTicketsResultSchema>
export type TicketTimelineItem = z.infer<typeof TicketTimelineItemSchema>
```

Extend `baseTicketSchema` with:

```ts
	firstViewedAt: z.string().nullable(),
	firstViewedByUserId: z.string().nullable(),
	isUnread: z.boolean(),
```

- [ ] **Step 4: Add contract endpoints**

In `packages/contracts/src/modules/v1/tickets/tickets.contract.ts`, import the new schemas:

```ts
import {
	CreateTicketSchema,
	ListMyTicketsInputSchema,
	ListMyTicketsResultSchema,
	TicketIdSchema,
	TicketSchema,
} from "./tickets.schema.js"
```

Add procedures:

```ts
	listMine: oc
		.route({
			method: "GET",
			path: "/tickets/mine",
			summary: "List my support tickets",
			description: "Retrieve support tickets submitted by the authenticated user",
			tags: ["Tickets"],
		})
		.input(ListMyTicketsInputSchema)
		.output(ListMyTicketsResultSchema),

	getMine: oc
		.route({
			method: "GET",
			path: "/tickets/mine/{id}",
			summary: "Get my support ticket",
			description: "Retrieve one authenticated user's support ticket",
			tags: ["Tickets"],
		})
		.input(TicketIdSchema)
		.output(TicketSchema),

	submitMine: oc
		.route({
			method: "POST",
			path: "/tickets/mine",
			summary: "Submit my support ticket",
			description: "Submit a support ticket for the authenticated user",
			tags: ["Tickets"],
		})
		.input(CreateTicketSchema)
		.output(TicketSchema),
```

Keep existing `submit` unchanged for compatibility.

- [ ] **Step 5: Run contract tests**

```bash
pnpm --filter @repo/contracts test -- tickets.schema.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src/modules/v1/tickets/tickets.schema.ts packages/contracts/src/modules/v1/tickets/tickets.contract.ts packages/contracts/src/modules/v1/tickets/tickets.schema.test.ts
git commit -m "feat: add user ticket contracts"
```

---

## Task 3: Admin Contracts For Read/View State

**Files:**
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.test.ts`

**Interfaces:**
- Produces: `AdminTicketSchema.firstViewedAt`, `firstViewedByUserId`, `isUnread`.
- Produces: `AdminListTicketsInputSchema.readStatus?: "all" | "unread" | "viewed"`.
- Produces: `AdminMarkTicketViewedSchema`.
- Produces endpoint `admin.markTicketViewed` -> `POST /admin/tickets/viewed`.
- Consumes: existing `AdminTicketIdSchema`, `AdminTicketSchema`, `AdminListTicketsInputSchema`.

- [ ] **Step 1: Add schema tests**

Append to `packages/contracts/src/modules/v1/admin/admin.schema.test.ts`:

```ts
import {
	AdminListTicketsInputSchema,
	AdminMarkTicketViewedSchema,
	AdminTicketSchema,
} from "./admin.schema.js"

it("parses admin ticket read metadata", () => {
	const result = AdminTicketSchema.safeParse({
		id: 8,
		name: "Grace Hopper",
		email: "grace@example.test",
		subject: "Account issue",
		priority: "high",
		concern: "I cannot see my document.",
		status: "received",
		authorId: "user_8",
		firstViewedAt: "2026-09-03T02:00:00.000Z",
		firstViewedByUserId: "admin_1",
		isUnread: false,
		createdAt: "2026-09-03T01:00:00.000Z",
		updatedAt: "2026-09-03T01:00:00.000Z",
	})

	expect(result.success).toBe(true)
})

it("parses ticket read status filter", () => {
	const result = AdminListTicketsInputSchema.parse({ readStatus: "unread" })

	expect(result.readStatus).toBe("unread")
})

it("parses mark ticket viewed input", () => {
	expect(AdminMarkTicketViewedSchema.parse({ id: 8 })).toEqual({ id: 8 })
})
```

- [ ] **Step 2: Run failing admin schema tests**

```bash
pnpm --filter @repo/contracts test -- admin.schema.test.ts
```

Expected: FAIL until the schemas are added.

- [ ] **Step 3: Extend admin schemas**

In `packages/contracts/src/modules/v1/admin/admin.schema.ts`, add read metadata to `AdminTicketSchema`:

```ts
	firstViewedAt: z.string().nullable(),
	firstViewedByUserId: z.string().nullable(),
	isUnread: z.boolean(),
```

Extend `AdminListTicketsInputSchema` with:

```ts
	readStatus: z.enum(["all", "unread", "viewed"]).optional().default("all"),
```

Add:

```ts
export const AdminMarkTicketViewedSchema = AdminTicketIdSchema
export type AdminMarkTicketViewedInput = z.infer<typeof AdminMarkTicketViewedSchema>
```

- [ ] **Step 4: Add admin contract endpoint**

In `packages/contracts/src/modules/v1/admin/admin.contract.ts`, import `AdminMarkTicketViewedSchema`, then add:

```ts
	markTicketViewed: oc
		.route({
			method: "POST",
			path: "/admin/tickets/viewed",
			summary: "Mark support ticket viewed (super admin)",
			tags: ["Admin"],
		})
		.input(AdminMarkTicketViewedSchema)
		.output(AdminTicketSchema),
```

- [ ] **Step 5: Run admin contract tests**

```bash
pnpm --filter @repo/contracts test -- admin.schema.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src/modules/v1/admin/admin.schema.ts packages/contracts/src/modules/v1/admin/admin.contract.ts packages/contracts/src/modules/v1/admin/admin.schema.test.ts
git commit -m "feat: add admin ticket view contract"
```

---

## Task 4: Backend User Ticket API

**Files:**
- Modify: `apps/backend/src/modules/v1/tickets/tickets.controller.ts`
- Modify: `apps/backend/src/modules/v1/tickets/tickets.service.ts`
- Create: `apps/backend/src/modules/v1/tickets/tickets.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/tickets/tickets.controller.spec.ts`

**Interfaces:**
- Consumes: `V1Inputs["ticket"]["listMine"]`, `V1Inputs["ticket"]["getMine"]`, `V1Inputs["ticket"]["submitMine"]`.
- Produces service methods:
  - `listMine({ authorId, input }: { authorId: string; input: V1Inputs["ticket"]["listMine"] })`
  - `getMine({ authorId, id }: { authorId: string; id: number })`
  - `submitMine({ authorId, payload }: { authorId: string; payload: V1Inputs["ticket"]["submitMine"] })`
- Produces mapper `toTicket(row: typeof tickets.$inferSelect)`.

- [ ] **Step 1: Add service tests**

Create `apps/backend/src/modules/v1/tickets/tickets.service.spec.ts` with tests for:

```ts
describe("TicketsService", () => {
	it("lists only tickets owned by the authenticated user", async () => {
		// Mock db.select().from().where().orderBy().limit().offset() to return rows
		// Assert where clause is built with tickets.authorId
	})

	it("throws NotFoundException when the authenticated user requests another user's ticket", async () => {
		// Mock db.select().from().where().limit() to return []
		// Assert service.getMine({ authorId: "user_1", id: 99 }) rejects with NotFoundException
	})

	it("stores authorId when submitting for the authenticated user", async () => {
		// Mock db.insert().values().returning() to return one ticket row
		// Assert values includes authorId: "user_1"
	})
})
```

Use concrete mock rows:

```ts
const mockTicketRow = {
	id: 1,
	name: "Ada Lovelace",
	email: "ada@example.test",
	subject: "Document question",
	priority: "medium" as const,
	concern: "Please review this.",
	status: "received" as const,
	authorId: "user_1",
	firstViewedAt: null,
	firstViewedByUserId: null,
	createdAt: new Date("2026-09-03T01:00:00.000Z"),
	updatedAt: new Date("2026-09-03T01:00:00.000Z"),
}
```

- [ ] **Step 2: Run failing service tests**

```bash
pnpm --filter @repo/backend test -- tickets.service.spec.ts
```

Expected: FAIL because methods do not exist.

- [ ] **Step 3: Add ticket mapper**

In `apps/backend/src/modules/v1/tickets/tickets.service.ts`, add a private mapper:

```ts
	private toTicket(row: typeof tickets.$inferSelect) {
		return {
			id: row.id,
			name: row.name,
			email: row.email,
			subject: row.subject,
			priority: row.priority,
			concern: row.concern,
			status: row.status,
			authorId: row.authorId,
			firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
			firstViewedByUserId: row.firstViewedByUserId,
			isUnread: row.firstViewedAt === null,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}
```

Update `findAll`, `findOne`, and `submit` to return `this.toTicket(row)`.

- [ ] **Step 4: Implement user-scoped methods**

Add:

```ts
	async listMine({ authorId, input }: { authorId: string; input: V1Inputs["ticket"]["listMine"] }) {
		const filters = [eq(tickets.authorId, authorId)]
		if (input.status) filters.push(eq(tickets.status, input.status))
		const where = and(...filters)
		const [countRow] = await db.select({ n: count() }).from(tickets).where(where)
		const rows = await db
			.select()
			.from(tickets)
			.where(where)
			.orderBy(desc(tickets.createdAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => this.toTicket(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getMine({ authorId, id }: { authorId: string; id: number }) {
		const [ticket] = await db
			.select()
			.from(tickets)
			.where(and(eq(tickets.id, id), eq(tickets.authorId, authorId)))
			.limit(1)
		if (!ticket) throw new NotFoundException(`Ticket with ID ${id} not found`)
		return this.toTicket(ticket)
	}

	async submitMine({
		authorId,
		payload,
	}: {
		authorId: string
		payload: V1Inputs["ticket"]["submitMine"]
	}) {
		const [ticket] = await db
			.insert(tickets)
			.values({
				name: payload.name,
				email: payload.email,
				subject: payload.subject,
				priority: payload.priority ?? "medium",
				concern: payload.concern,
				authorId,
			})
			.returning()
		if (!ticket) throw new InternalServerErrorException("Ticket not created")
		return this.toTicket(ticket)
	}
```

Import `and` and `count` from `drizzle-orm`.

- [ ] **Step 5: Add controller endpoints**

In `apps/backend/src/modules/v1/tickets/tickets.controller.ts`, add authenticated methods:

```ts
	@Implement(v1.ticket.listMine)
	@UseGuards(QlegalSessionGuard)
	async listMyTickets(@Session() session: UserSession) {
		return implement(v1.ticket.listMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.listMine({ authorId: actorId, input })
		})
	}

	@Implement(v1.ticket.getMine)
	@UseGuards(QlegalSessionGuard)
	async getMyTicket(@Session() session: UserSession) {
		return implement(v1.ticket.getMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.getMine({ authorId: actorId, id: input.id })
		})
	}

	@Implement(v1.ticket.submitMine)
	@UseGuards(QlegalSessionGuard)
	async submitMyTicket(@Session() session: UserSession) {
		return implement(v1.ticket.submitMine).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.ticketsService.submitMine({ authorId: actorId, payload: input })
		})
	}
```

Add imports for `Session`, `type UserSession`, and `ORPCError`.

- [ ] **Step 6: Update controller auth tests**

Extend `apps/backend/src/modules/v1/tickets/tickets.controller.spec.ts` mock config:

```ts
v1: {
	ticket: {
		list: {},
		get: {},
		submit: {},
		listMine: {},
		getMine: {},
		submitMine: {},
	},
},
```

Add assertions that `listMyTickets`, `getMyTicket`, and `submitMyTicket` use `QlegalSessionGuard`.

- [ ] **Step 7: Run backend ticket tests**

```bash
pnpm --filter @repo/backend test -- tickets
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/backend/src/modules/v1/tickets/tickets.controller.ts apps/backend/src/modules/v1/tickets/tickets.service.ts apps/backend/src/modules/v1/tickets/tickets.controller.spec.ts apps/backend/src/modules/v1/tickets/tickets.service.spec.ts
git commit -m "feat: add authenticated ticket dashboard api"
```

---

## Task 5: Backend Admin Mark Viewed

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.service.spec.ts`

**Interfaces:**
- Consumes: `AdminMarkTicketViewedInput`.
- Produces service method `markTicketViewed(id: number, actorUserId: string): Promise<AdminTicket>`.
- Produces audit event `admin_ticket_viewed` with payload `{ firstView: true }`.
- Extends `listTicketAudits` to return `admin_ticket_status_updated` and `admin_ticket_viewed`.

- [ ] **Step 1: Add service tests**

In `apps/backend/src/modules/v1/admin/admin.service.spec.ts`, add tests:

```ts
describe("markTicketViewed", () => {
	it("sets firstViewedAt and firstViewedByUserId when the ticket is unread", async () => {
		// Mock existing ticket with firstViewedAt: null
		// Mock update returning row with firstViewedAt set
		// Assert audit event "admin_ticket_viewed" is inserted once
	})

	it("does not overwrite firstViewedAt when the ticket was already viewed", async () => {
		// Mock existing ticket with firstViewedAt: Date
		// Assert returned ticket keeps original firstViewedAt
		// Assert no second viewed audit event is inserted
	})

	it("filters unread tickets in listTickets", async () => {
		// Call listTickets({ limit: 20, offset: 0, readStatus: "unread" })
		// Assert the where clause includes isNull(tickets.firstViewedAt)
	})
})
```

- [ ] **Step 2: Run failing admin service tests**

```bash
pnpm --filter @repo/backend test -- admin.service.spec.ts
```

Expected: FAIL until service changes exist.

- [ ] **Step 3: Extend `toAdminTicket` mapper**

In `apps/backend/src/modules/v1/admin/admin.service.ts`, add:

```ts
firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
firstViewedByUserId: row.firstViewedByUserId,
isUnread: row.firstViewedAt === null,
```

- [ ] **Step 4: Add read-status filters**

In `listTickets`, after status/priority filters:

```ts
if (input.readStatus === "unread") {
	filters.push(isNull(tickets.firstViewedAt))
}

if (input.readStatus === "viewed") {
	filters.push(sql`${tickets.firstViewedAt} is not null`)
}
```

- [ ] **Step 5: Include viewed audits**

Change `listTicketAudits` event filter to:

```ts
inArray(auditEvents.eventType, ["admin_ticket_status_updated", "admin_ticket_viewed"])
```

Keep `targetTable === "tickets"` and `targetId === String(id)`.

- [ ] **Step 6: Add `markTicketViewed` service method**

Add:

```ts
async markTicketViewed(id: number, actorUserId: string) {
	const [existing] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
	if (!existing) throw new NotFoundException(`Ticket ${id} not found`)

	if (existing.firstViewedAt) {
		return this.toAdminTicket(existing)
	}

	const viewedAt = new Date()
	const [updated] = await db
		.update(tickets)
		.set({
			firstViewedAt: viewedAt,
			firstViewedByUserId: actorUserId,
			updatedAt: new Date(),
		})
		.where(and(eq(tickets.id, id), isNull(tickets.firstViewedAt)))
		.returning()

	const result = updated ?? existing

	if (updated) {
		await this.insertAudit(actorUserId, "admin_ticket_viewed", "tickets", String(id), {
			firstView: true,
		})
	}

	return this.toAdminTicket(result)
}
```

- [ ] **Step 7: Add controller endpoint**

In `apps/backend/src/modules/v1/admin/admin.controller.ts`, add:

```ts
	@Roles("super_admin")
	@Implement(v1.admin.markTicketViewed)
	async markTicketViewed(@Session() session: UserSession) {
		return implement(v1.admin.markTicketViewed).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.markTicketViewed(input.id, actorId)
		})
	}
```

- [ ] **Step 8: Run admin backend tests**

```bash
pnpm --filter @repo/backend test -- admin
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/backend/src/modules/v1/admin/admin.controller.ts apps/backend/src/modules/v1/admin/admin.service.ts apps/backend/src/modules/v1/admin/admin.service.spec.ts
git commit -m "feat: track admin ticket views"
```

---

## Task 6: Frontend Ticket Hooks

**Files:**
- Create: `apps/web/features/tickets/api/tickets.hooks.ts`
- Modify: `apps/web/features/admin/api/admin.hooks.ts`

**Interfaces:**
- Produces:
  - `useMyTicketsQuery(input: ListMyTicketsInput)`
  - `useMyTicketQuery(id: number | null)`
  - `useSubmitMyTicketMutation()`
  - `useMarkAdminTicketViewedMutation()`
- Consumes: `orpc`, `orpcClient`, `ListMyTicketsInput`, `ListMyTicketsResult`, `Ticket`, `CreateTicketInput`, `AdminMarkTicketViewedInput`, `AdminTicket`.

- [ ] **Step 1: Create user ticket hooks**

Create `apps/web/features/tickets/api/tickets.hooks.ts`:

```ts
"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { CreateTicketInput, ListMyTicketsInput, ListMyTicketsResult, Ticket } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useMyTicketsQuery(input: ListMyTicketsInput) {
	return useQuery<ListMyTicketsResult>({
		...api.ticket.listMine.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useMyTicketQuery(id: number | null) {
	return useQuery<Ticket>({
		...api.ticket.getMine.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && Number(id) > 0,
			staleTime: 15 * 1000,
		}),
	})
}

export function useSubmitMyTicketMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateTicketInput) =>
			(orpcClient as { ticket: { submitMine: (input: CreateTicketInput) => Promise<Ticket> } })
				.ticket.submitMine(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.ticket.listMine.key() })
		},
	})
}
```

- [ ] **Step 2: Add admin viewed hook**

In `apps/web/features/admin/api/admin.hooks.ts`, import `AdminMarkTicketViewedInput`, then add:

```ts
export function useMarkAdminTicketViewedMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminMarkTicketViewedInput) =>
			(
				orpcClient as {
					admin: {
						markTicketViewed: (input: AdminMarkTicketViewedInput) => Promise<AdminTicket>
					}
				}
			).admin.markTicketViewed(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listTickets.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.getTicket.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listTicketAudits.key() })
		},
	})
}
```

- [ ] **Step 3: Run typecheck**

```bash
pnpm typecheck
```

Expected: PASS for hook types.

- [ ] **Step 4: Commit**

```bash
git add apps/web/features/tickets/api/tickets.hooks.ts apps/web/features/admin/api/admin.hooks.ts
git commit -m "feat: add ticket query hooks"
```

---

## Task 7: User Submit Ticket Dashboard UI

**Files:**
- Modify: `apps/web/app/(site)/submit-ticket/page.tsx`
- Create: `apps/web/features/tickets/components/submit-ticket-content.tsx`
- Create: `apps/web/features/tickets/components/submit-ticket-dialog.tsx`
- Create: `apps/web/features/tickets/components/user-ticket-table.tsx`
- Create: `apps/web/features/tickets/components/user-ticket-detail.tsx`

**Interfaces:**
- Consumes: hooks from `apps/web/features/tickets/api/tickets.hooks.ts`.
- Produces UI behavior:
  - `/submit-ticket` displays a compact header and `Submit ticket` button.
  - Submitted tickets render in a table.
  - Loading states render shadcn `Skeleton` rows and detail blocks.
  - The submit form opens in a `Dialog`.
  - Clicking a ticket row selects it and shows details/timeline on the same page.

- [ ] **Step 1: Replace route page with thin wrapper**

Change `apps/web/app/(site)/submit-ticket/page.tsx` to:

```tsx
import type { Metadata } from "next"

import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

export const metadata: Metadata = {
	title: "Support Tickets",
	description: "Submit and review your QLegal support tickets.",
}

export default function SubmitTicketPage() {
	return <SubmitTicketContent />
}
```

- [ ] **Step 2: Build dialog form**

Create `apps/web/features/tickets/components/submit-ticket-dialog.tsx` as a client component. It should:

- Use `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, and `DialogTrigger`.
- Use the existing `useAuthProfileMeQuery()` for read-only `name` and `email`.
- Use `useSubmitMyTicketMutation()`.
- Disable submit when profile name/email are missing or mutation is pending.
- On success, reset the form, close the dialog, and show `toast.success("Ticket submitted.")`.
- On error, show a concise inline `role="alert"` message.

Use these fields:

```tsx
const payload = {
	name: profileName,
	email: profileEmail,
	subject: String(formData.get("subject") ?? "").trim(),
	priority: String(formData.get("priority") ?? "medium") as TicketPriority,
	concern: String(formData.get("concern") ?? "").trim(),
}
```

- [ ] **Step 3: Build table component**

Create `apps/web/features/tickets/components/user-ticket-table.tsx` with:

```tsx
interface UserTicketTableProps {
	tickets: Ticket[]
	selectedTicketId: number | null
	onSelectTicket: (ticketId: number) => void
}
```

Columns:
- Ticket number: `#${ticket.id}`
- Subject
- Submitted date
- Priority badge
- Status badge
- Read state: `Unread` when `ticket.isUnread`, otherwise `Viewed`

Row coloring:

```ts
function ticketRowClass(ticket: Ticket, selectedTicketId: number | null) {
	if (ticket.id === selectedTicketId) return "bg-muted"
	if (ticket.isUnread) return "bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
	if (ticket.status === "in_progress") return "bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20"
	if (ticket.status === "resolved") return "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
	if (ticket.status === "closed") return "bg-muted/40 hover:bg-muted/60"
	return "hover:bg-muted/50"
}
```

- [ ] **Step 4: Build detail component**

Create `apps/web/features/tickets/components/user-ticket-detail.tsx` with:

```tsx
interface UserTicketDetailProps {
	ticketId: number | null
}
```

Timeline rules:
- Always show `Ticket submitted` using `createdAt`.
- Show `Viewed by support` when `firstViewedAt` is non-null.
- Show current status as the latest status item using `updatedAt`, with label `Status: ${prettyLabel(ticket.status)}`.
- Sort timeline by date ascending.

The details section must show:
- Ticket number
- Subject
- Priority
- Status
- Submitted date
- Viewed date or `Not viewed yet`
- Full concern text

- [ ] **Step 5: Build content shell**

Create `apps/web/features/tickets/components/submit-ticket-content.tsx` as a client component. It should:

- Keep `page`, `selectedTicketId`, and dialog state in local component state.
- Call `useMyTicketsQuery({ limit: 20, offset: page * 20 })`.
- Select the first ticket automatically after the first successful list load when no ticket is selected.
- Render a minimal header: `Support tickets`, a small muted description, and the dialog trigger button.
- Render skeleton table rows while `ticketsQ.isPending`.
- Render the table and detail in a responsive grid: `lg:grid-cols-[minmax(0,1fr)_24rem]`.
- Render an empty state with `No tickets yet.` and the same submit dialog trigger.

- [ ] **Step 6: Run frontend typecheck**

```bash
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 7: Start web app and inspect**

```bash
pnpm dev:web
```

Open `/submit-ticket`. Verify:
- Skeletons show during loading.
- Table appears after tickets load.
- Submit form opens in dialog.
- Submitted ticket appears after successful mutation.
- Selecting a row updates detail panel.
- Mobile layout stacks table and detail without overlapping text.

- [ ] **Step 8: Commit**

```bash
git add 'apps/web/app/(site)/submit-ticket/page.tsx' apps/web/features/tickets
git commit -m "feat: redesign submit ticket page"
```

---

## Task 8: Superadmin Read Status UI

**Files:**
- Modify: `apps/web/features/admin/components/admin-tickets-content.tsx`
- Modify: `apps/web/features/admin/components/admin-ticket-detail-content.tsx`

**Interfaces:**
- Consumes: `AdminTicket.isUnread`, `AdminTicket.firstViewedAt`, `AdminListTicketsInput.readStatus`, `useMarkAdminTicketViewedMutation`.
- Produces:
  - Read filter in admin tickets list.
  - View button marks unread ticket viewed before navigating.
  - Detail page marks unread ticket viewed on load.
  - Timeline includes `Viewed by support`.

- [ ] **Step 1: Add read-status filter state**

In `admin-tickets-content.tsx`, add:

```ts
type TicketReadStatusFilter = "all" | "unread" | "viewed"
const READ_STATUS_OPTIONS: TicketReadStatusFilter[] = ["all", "unread", "viewed"]
const [readStatus, setReadStatus] = React.useState<TicketReadStatusFilter>("all")
```

Include it in `useAdminTicketsQuery` input:

```ts
...(readStatus !== "all" ? { readStatus } : {}),
```

Add a fourth filter control for read status.

- [ ] **Step 2: Add admin list row coloring**

Add:

```ts
function adminTicketRowClass(ticket: AdminTicket) {
	if (ticket.isUnread) return "bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
	if (ticket.status === "in_progress") return "bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20"
	if (ticket.status === "resolved") return "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
	if (ticket.status === "closed") return "bg-muted/40 hover:bg-muted/60"
	return "hover:bg-muted/50"
}
```

Use it on `<TableRow>`.

- [ ] **Step 3: Mark viewed when View is clicked**

Use the new hook:

```ts
const markViewed = useMarkAdminTicketViewedMutation()

async function onViewTicket(ticket: AdminTicket) {
	if (ticket.isUnread) {
		await markViewed.mutateAsync({ id: ticket.id })
	}
	router.push(`/admin/tickets/${ticket.id}`)
}
```

Disable the clicked row’s View button while `markViewed.isPending`.

- [ ] **Step 4: Show read state in admin table**

Add a `Read` column:

```tsx
<Badge variant={ticket.isUnread ? "default" : "secondary"}>
	{ticket.isUnread ? "Unread" : "Viewed"}
</Badge>
```

- [ ] **Step 5: Mark viewed on admin detail load**

In `admin-ticket-detail-content.tsx`, call `useMarkAdminTicketViewedMutation()` and add:

```ts
React.useEffect(() => {
	if (!ticketQ.data?.isUnread || markViewed.isPending) return
	void markViewed.mutateAsync({ id: ticketQ.data.id })
}, [ticketQ.data?.id, ticketQ.data?.isUnread, markViewed])
```

Use a stable mutation object pattern if the exhaustive-deps lint rule complains:

```ts
const markViewedRef = React.useRef(markViewed)
markViewedRef.current = markViewed
```

- [ ] **Step 6: Render viewed timeline item**

Extend `TicketTimelineItem` union with:

```ts
| {
		type: "viewed"
		label: string
		occurredAt: string
		actorUserId: string | null
  }
```

In `buildTimeline`, add:

```ts
if (ticket.firstViewedAt) {
	items.push({
		type: "viewed",
		label: "Viewed by support",
		occurredAt: ticket.firstViewedAt,
		actorUserId: ticket.firstViewedByUserId,
	})
}
```

In the audit loop, handle `admin_ticket_viewed` as a fallback when present:

```ts
if (audit.eventType === "admin_ticket_viewed") {
	items.push({
		type: "viewed",
		label: "Viewed by support",
		occurredAt: audit.occurredAt,
		actorUserId: audit.actorUserId,
	})
	continue
}
```

Deduplicate viewed items by timestamp before sorting.

- [ ] **Step 7: Run frontend typecheck**

```bash
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 8: Inspect admin UI**

Run:

```bash
pnpm dev:web
```

Open `/admin/tickets`. Verify:
- Read filter works.
- Unread rows use the unread color.
- In-progress, resolved, and closed rows use distinct colors.
- Clicking View marks the ticket viewed and then navigates.
- `/admin/tickets/[id]` includes a viewed timeline item.

- [ ] **Step 9: Commit**

```bash
git add apps/web/features/admin/components/admin-tickets-content.tsx apps/web/features/admin/components/admin-ticket-detail-content.tsx
git commit -m "feat: show ticket read status in admin"
```

---

## Task 9: Full Verification

**Files:**
- All changed files from Tasks 1-8.

**Interfaces:**
- Consumes: completed frontend, backend, contracts, and database changes.
- Produces: verified implementation ready for review.

- [ ] **Step 1: Run formatting**

```bash
pnpm format:fix
```

Expected: formatting completes without unstaged unrelated rewrites outside changed files.

- [ ] **Step 2: Run lint**

```bash
pnpm lint
```

Expected: PASS.

- [ ] **Step 3: Run typecheck**

```bash
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 4: Run backend tests**

```bash
pnpm --filter @repo/backend test -- tickets admin
```

Expected: PASS.

- [ ] **Step 5: Run contract tests**

```bash
pnpm --filter @repo/contracts test -- tickets.schema.test.ts admin.schema.test.ts
```

Expected: PASS.

- [ ] **Step 6: Apply database migration locally**

```bash
pnpm db:migrate
```

Expected: migration completes and `tickets` has `first_viewed_at` and `first_viewed_by_user_id`.

- [ ] **Step 7: Manual browser verification**

Run:

```bash
pnpm dev
```

Verify these flows:
- User opens `/submit-ticket` and sees skeletons while ticket data loads.
- User clicks `Submit ticket`, fills subject/priority/concern, submits, and sees the new ticket in the table.
- User clicks a submitted ticket and sees ticket number, dates, concern, and timeline.
- Superadmin opens `/admin/tickets` and sees unread tickets highlighted.
- Superadmin clicks View on an unread ticket; row becomes viewed after returning to list.
- User sees `Viewed by support` in the ticket timeline after superadmin view.
- Superadmin changes status to `in_progress`, `resolved`, and `closed`; both admin and user timelines reflect the status progression.

- [ ] **Step 8: Final commit**

```bash
git status --short
git add .
git commit -m "feat: complete submit ticket dashboard redesign"
```

Only run the final commit if previous task commits were not made. If each task was committed separately, skip this step and keep the task commits.

---

## Self-Review

**Spec coverage:** The plan covers the `/submit-ticket` table, dialog form, skeleton loading, minimalist layout, detail panel, timeline, submitted/viewed/status events, superadmin view status, global unread definition, and row coloring for unread/in-progress/resolved/closed.

**Placeholder scan:** No placeholder strings are required for implementers. The only generated migration path uses `<generated>` because Drizzle chooses the directory name at generation time.

**Type consistency:** Ticket read fields are named consistently across database camel-case schema (`firstViewedAt`, `firstViewedByUserId`), SQL columns (`first_viewed_at`, `first_viewed_by_user_id`), contracts, backend mappers, and frontend UI. Status values remain the existing `"received" | "in_progress" | "resolved" | "closed"` union.
