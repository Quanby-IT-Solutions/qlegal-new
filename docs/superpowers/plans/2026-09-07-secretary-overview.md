# Secretary Overview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the card-only secretary overview with a date-centered daily operations page that shows current appointments, upcoming appointments, and secretary work queues for assigned sub-organization ENPs.

**Architecture:** Extend the secretary oRPC contract to return operational overview rows in addition to existing metrics. Reuse existing secretary service list/count logic and existing web table/action components where practical, while keeping `app/(secretary)` as routing-only. Frontend state should deep-link the selected date and ENP filter through query params.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Hugeicons, TanStack Query, oRPC, NestJS, Drizzle ORM, PostgreSQL, Jest/Vitest.

**Spec:** `docs/superpowers/specs/2026-09-07-secretary-overview.md`

## Global Constraints

- Use `pnpm`, never npm/yarn.
- Keep `apps/web/app/**` routing-only; business logic lives in `apps/web/features/**`.
- No barrel files in `apps/**`.
- Co-locate app-local types with the code using them.
- Secretary data must remain scoped to the authenticated secretary's sub-organization memberships.
- The overview must not be card-only; the daily agenda table is the primary content.
- Date labels must clarify timestamp semantics across datasets.

---

## File Structure

- Modify `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`: add schemas/types for overview appointment rows, action queue counts, ENP workload rows, and date metadata.
- Modify `packages/contracts/src/modules/v1/secretary/secretary.schema.test.ts`: add schema coverage for the richer overview payload.
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.ts`: assemble selected-date overview rows and queue counts.
- Modify `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`: add service tests for date-scoped appointment rows, ENP scoping, and action queues.
- Modify `apps/web/features/secretary/api/secretary.hooks.ts`: keep the overview query hook typed against the richer payload.
- Modify `apps/web/features/secretary/components/secretary-console-content.tsx`: replace card-only layout with date controls, agenda, queue summary, and ENP workload.
- Create `apps/web/features/secretary/lib/secretary-overview-date.ts`: query-param/date helpers for selected date navigation.
- Create `apps/web/features/secretary/lib/secretary-overview-date.test.ts`: deterministic unit tests for date helper behavior.
- Create `apps/web/features/secretary/components/secretary-console-content.test.tsx`: render tests for date controls, agenda rows, empty states, and query inputs.

---

### Task 1: Add Secretary Overview Date Helpers

**Files:**
- Create: `apps/web/features/secretary/lib/secretary-overview-date.ts`
- Create: `apps/web/features/secretary/lib/secretary-overview-date.test.ts`

**Interfaces:**
- Produces: `todayYmd(now?: Date): string`
- Produces: `addDaysToYmd(value: string, days: number): string`
- Produces: `selectedOverviewDateFromSearch(params: { get(name: string): string | null }, fallback?: Date): string`
- Produces: `secretaryOverviewSearchParams(input: { date: string; enpUserId: string }): URLSearchParams`

- [ ] **Step 1: Write failing date helper tests**

```ts
import { describe, expect, it } from "vitest"

import {
	addDaysToYmd,
	secretaryOverviewSearchParams,
	selectedOverviewDateFromSearch,
	todayYmd,
} from "./secretary-overview-date"

describe("secretary overview date helpers", () => {
	it("formats today's date as YYYY-MM-DD in local time", () => {
		expect(todayYmd(new Date("2026-09-07T08:15:00+08:00"))).toBe("2026-09-07")
	})

	it("adds days to a YYYY-MM-DD value", () => {
		expect(addDaysToYmd("2026-09-07", 1)).toBe("2026-09-08")
		expect(addDaysToYmd("2026-09-07", -1)).toBe("2026-09-06")
	})

	it("falls back to today when the query date is missing or invalid", () => {
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => null },
				new Date("2026-09-07T08:15:00+08:00")
			)
		).toBe("2026-09-07")
		expect(
			selectedOverviewDateFromSearch(
				{ get: () => "not-a-date" },
				new Date("2026-09-07T08:15:00+08:00")
			)
		).toBe("2026-09-07")
	})

	it("preserves non-default overview filters in query params", () => {
		expect(secretaryOverviewSearchParams({ date: "2026-09-08", enpUserId: "all" }).toString()).toBe(
			"date=2026-09-08"
		)
		expect(
			secretaryOverviewSearchParams({ date: "2026-09-08", enpUserId: "enp-1" }).toString()
		).toBe("date=2026-09-08&enpUserId=enp-1")
	})
})
```

- [ ] **Step 2: Run the failing test**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/lib/secretary-overview-date.test.ts
```

Expected: fails because the helper file does not exist.

- [ ] **Step 3: Implement the date helpers**

```ts
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/

function pad2(value: number): string {
	return String(value).padStart(2, "0")
}

function toLocalYmd(date: Date): string {
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function todayYmd(now = new Date()): string {
	return toLocalYmd(now)
}

export function addDaysToYmd(value: string, days: number): string {
	const parsed = new Date(`${value}T00:00:00`)
	if (!YMD_RE.test(value) || Number.isNaN(parsed.getTime())) return todayYmd()
	parsed.setDate(parsed.getDate() + days)
	return toLocalYmd(parsed)
}

export function selectedOverviewDateFromSearch(
	params: { get(name: string): string | null },
	fallback = new Date()
): string {
	const value = params.get("date")
	if (!value || !YMD_RE.test(value)) return todayYmd(fallback)
	const parsed = new Date(`${value}T00:00:00`)
	if (Number.isNaN(parsed.getTime())) return todayYmd(fallback)
	return value
}

export function secretaryOverviewSearchParams(input: {
	date: string
	enpUserId: string
}): URLSearchParams {
	const params = new URLSearchParams()
	params.set("date", input.date)
	if (input.enpUserId !== "all") params.set("enpUserId", input.enpUserId)
	return params
}
```

- [ ] **Step 4: Verify date helper tests pass**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/lib/secretary-overview-date.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/secretary/lib/secretary-overview-date.ts apps/web/features/secretary/lib/secretary-overview-date.test.ts
git commit -m "feat: add secretary overview date helpers"
```

---

### Task 2: Extend Secretary Overview Contract

**Files:**
- Modify: `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- Modify: `packages/contracts/src/modules/v1/secretary/secretary.schema.test.ts`

**Interfaces:**
- Consumes: existing `SecretaryAppointmentSchema`, `SecretaryAssignedEnpSchema`, `SecretaryOverviewMetricsSchema`
- Produces: `SecretaryOverviewActionQueueSchema`
- Produces: `SecretaryOverviewEnpWorkloadSchema`
- Produces: extended `SecretaryOverviewSchema`

- [ ] **Step 1: Write failing schema test**

```ts
import { describe, expect, it } from "vitest"

import { SecretaryOverviewSchema } from "./secretary.schema"

describe("SecretaryOverviewSchema", () => {
	it("accepts a date-centered operational overview", () => {
		const result = SecretaryOverviewSchema.parse({
			selectedDate: "2026-09-07",
			dateLabels: {
				appointments: "Scheduled on selected date",
				documentReviews: "Created on selected date",
				enbAccessRequests: "Requested on selected date",
				registryActs: "Executed on selected date",
			},
			assignedEnps: [
				{
					id: "enp-1",
					name: "ENP One",
					email: "enp1@example.com",
					assignmentId: "membership-1",
					assignedAt: "2026-09-01T00:00:00.000Z",
				},
			],
			metrics: {
				appointments: 2,
				documentReviews: 1,
				quicksignProjects: 0,
				enbAccessRequests: 1,
				registryActs: 1,
				pendingScSyncs: 1,
			},
			currentAppointments: [],
			upcomingAppointments: [
				{
					id: "appt-1",
					enpUserId: "enp-1",
					enpName: "ENP One",
					clientUserId: "client-1",
					title: "Affidavit",
					status: "confirmed",
					scheduledAt: "2026-09-07T02:00:00.000Z",
					durationMinutes: 30,
					sessionMode: "remote",
					notarizationType: "jurat",
					files: [],
					createdAt: "2026-09-01T00:00:00.000Z",
				},
			],
			actionQueue: {
				needsQuote: 1,
				quoteSent: 1,
				needsReassignment: 1,
				awaitingClientReassignment: 1,
				pendingEnbAccess: 1,
				pendingScSyncs: 1,
			},
			enpWorkload: [
				{
					enpUserId: "enp-1",
					enpName: "ENP One",
					appointments: 2,
					inSession: 0,
					documentReviews: 1,
					needsReassignment: 1,
				},
			],
		})

		expect(result.selectedDate).toBe("2026-09-07")
		expect(result.actionQueue.needsQuote).toBe(1)
	})
})
```

- [ ] **Step 2: Run the failing schema test**

```bash
pnpm --filter @repo/contracts test secretary.schema.test.ts
```

Expected: fails because the overview schema does not include the new fields.

- [ ] **Step 3: Extend the schema**

```ts
export const SecretaryOverviewActionQueueSchema = z.object({
	needsQuote: z.number().int().nonnegative(),
	quoteSent: z.number().int().nonnegative(),
	needsReassignment: z.number().int().nonnegative(),
	awaitingClientReassignment: z.number().int().nonnegative(),
	pendingEnbAccess: z.number().int().nonnegative(),
	pendingScSyncs: z.number().int().nonnegative(),
})

export const SecretaryOverviewEnpWorkloadSchema = z.object({
	enpUserId: z.string(),
	enpName: z.string(),
	appointments: z.number().int().nonnegative(),
	inSession: z.number().int().nonnegative(),
	documentReviews: z.number().int().nonnegative(),
	needsReassignment: z.number().int().nonnegative(),
})

export const SecretaryOverviewSchema = z.object({
	selectedDate: CalendarYmdStringSchema,
	dateLabels: z.object({
		appointments: z.string(),
		documentReviews: z.string(),
		enbAccessRequests: z.string(),
		registryActs: z.string(),
	}),
	assignedEnps: z.array(SecretaryAssignedEnpSchema),
	metrics: SecretaryOverviewMetricsSchema,
	currentAppointments: z.array(SecretaryAppointmentSchema),
	upcomingAppointments: z.array(SecretaryAppointmentSchema),
	actionQueue: SecretaryOverviewActionQueueSchema,
	enpWorkload: z.array(SecretaryOverviewEnpWorkloadSchema),
})
```

Also export inferred types:

```ts
export type SecretaryOverviewActionQueue = z.infer<typeof SecretaryOverviewActionQueueSchema>
export type SecretaryOverviewEnpWorkload = z.infer<typeof SecretaryOverviewEnpWorkloadSchema>
```

- [ ] **Step 4: Verify contracts tests pass**

```bash
pnpm --filter @repo/contracts test secretary.schema.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/modules/v1/secretary/secretary.schema.ts packages/contracts/src/modules/v1/secretary/secretary.schema.test.ts
git commit -m "feat: extend secretary overview contract"
```

---

### Task 3: Build Backend Overview Aggregation

**Files:**
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Modify: `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`

**Interfaces:**
- Consumes: extended `SecretaryOverview`
- Produces: `getOverview(secretaryUserId: string, input: SecretaryScopedFilterInput): Promise<SecretaryOverview>` with selected-date rows and queues

- [ ] **Step 1: Add failing service test for selected-date appointment rows**

```ts
it("returns current and upcoming appointments for the selected date", async () => {
	const service = createService(createMemoryDb())

	const overview = await service.getOverview("sec-1", {
		from: "2026-08-20",
		to: "2026-08-20",
	})

	expect(overview.selectedDate).toBe("2026-08-20")
	expect(overview.upcomingAppointments.map(row => row.id)).toEqual(["appt-visible"])
	expect(overview.currentAppointments).toEqual([])
	expect(overview.dateLabels.appointments).toBe("Scheduled on selected date")
})
```

- [ ] **Step 2: Add failing service test for action queues**

```ts
it("returns secretary action queue counts for the selected scope", async () => {
	const service = createService(createMemoryDb())

	const overview = await service.getOverview("sec-1", {
		from: "2026-08-20",
		to: "2026-08-20",
	})

	expect(overview.actionQueue).toMatchObject({
		needsQuote: 1,
		quoteSent: 0,
		needsReassignment: 0,
		awaitingClientReassignment: 0,
		pendingEnbAccess: 0,
		pendingScSyncs: 0,
	})
})
```

- [ ] **Step 3: Run failing backend tests**

```bash
pnpm --filter backend test secretary.service.spec.ts
```

Expected: fails because `getOverview` still returns only `assignedEnps` and `metrics`.

- [ ] **Step 4: Add helper methods in `SecretaryService`**

Add private helpers:

```ts
private selectedDateFromInput(input: SecretaryScopedFilterInput): string {
	return input.from ?? input.to ?? new Date().toISOString().slice(0, 10)
}

private overviewListInput(input: SecretaryScopedFilterInput): SecretaryScopedListInput {
	return {
		...input,
		limit: 100,
		offset: 0,
	}
}

private splitOverviewAppointments(rows: SecretaryAppointment[]): {
	currentAppointments: SecretaryAppointment[]
	upcomingAppointments: SecretaryAppointment[]
} {
	const nowMs = Date.now()
	const currentAppointments = rows.filter(row => row.status === "in_session")
	const upcomingAppointments = rows
		.filter(row => row.status === "confirmed" && new Date(row.scheduledAt).getTime() >= nowMs)
		.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
		.slice(0, 12)
	return { currentAppointments, upcomingAppointments }
}
```

- [ ] **Step 5: Update `getOverview` implementation**

After metrics are calculated, fetch selected-date rows:

```ts
const listInput = this.overviewListInput(input)
const [appointmentsPage, needsQuote, quoteSent, cancelledPage, pendingEnbAccess] =
	await Promise.all([
		this.listAppointments(secretaryUserId, {
			...listInput,
			status: "confirmed,in_session",
		}),
		this.countDocumentReviews(enpIds, { ...input, status: "pending" }),
		this.countDocumentReviews(enpIds, { ...input, status: "quote_sent" }),
		this.listCancelledAppointments(secretaryUserId, listInput),
		this.countEnbAccessRequests(enpIds, { ...input, status: "pending" }),
	])

const { currentAppointments, upcomingAppointments } = this.splitOverviewAppointments(
	appointmentsPage.items
)
const needsReassignment = cancelledPage.items.filter(row => !row.activeReassignmentProposal).length
const awaitingClientReassignment = cancelledPage.items.filter(
	row => row.activeReassignmentProposal?.status === "pending"
).length
```

Return:

```ts
return {
	selectedDate: this.selectedDateFromInput(input),
	dateLabels: {
		appointments: "Scheduled on selected date",
		documentReviews: "Created on selected date",
		enbAccessRequests: "Requested on selected date",
		registryActs: "Executed on selected date",
	},
	assignedEnps,
	metrics,
	currentAppointments,
	upcomingAppointments,
	actionQueue: {
		needsQuote,
		quoteSent,
		needsReassignment,
		awaitingClientReassignment,
		pendingEnbAccess,
		pendingScSyncs: pendingSc,
	},
	enpWorkload: assignedEnps.map(enp => ({
		enpUserId: enp.id,
		enpName: enp.name,
		appointments: appointmentsPage.items.filter(row => row.enpUserId === enp.id).length,
		inSession: currentAppointments.filter(row => row.enpUserId === enp.id).length,
		documentReviews: 0,
		needsReassignment: cancelledPage.items.filter(row => row.enpUserId === enp.id).length,
	})),
}
```

- [ ] **Step 6: Verify backend tests pass**

```bash
pnpm --filter backend test secretary.service.spec.ts
```

- [ ] **Step 7: Commit**

```bash
git add apps/backend/src/modules/v1/secretary/secretary.service.ts apps/backend/src/modules/v1/secretary/secretary.service.spec.ts
git commit -m "feat: return secretary daily overview data"
```

---

### Task 4: Render Date Controls And Summary Header

**Files:**
- Modify: `apps/web/features/secretary/components/secretary-console-content.tsx`
- Create: `apps/web/features/secretary/components/secretary-console-content.test.tsx`

**Interfaces:**
- Consumes: `selectedOverviewDateFromSearch`, `addDaysToYmd`, `secretaryOverviewSearchParams`
- Consumes: `useSecretaryOverviewQuery({ enpUserId?, from, to })`

- [ ] **Step 1: Write failing render test for date controls**

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SecretaryConsoleContent } from "./secretary-console-content"

vi.mock("next/navigation", () => ({
	usePathname: () => "/secretary",
	useRouter: () => ({ replace: vi.fn() }),
	useSearchParams: () => new URLSearchParams("date=2026-09-07"),
}))

vi.mock("@/features/secretary/api/secretary.hooks", () => ({
	useSecretaryAssignedEnpsQuery: () => ({
		isPending: false,
		data: [{ id: "enp-1", name: "ENP One", email: "enp1@example.com", assignmentId: "m1", assignedAt: "2026-09-01T00:00:00.000Z" }],
	}),
	useSecretaryOverviewQuery: () => ({
		isPending: false,
		data: {
			selectedDate: "2026-09-07",
			dateLabels: {
				appointments: "Scheduled on selected date",
				documentReviews: "Created on selected date",
				enbAccessRequests: "Requested on selected date",
				registryActs: "Executed on selected date",
			},
			assignedEnps: [],
			metrics: { appointments: 0, documentReviews: 0, quicksignProjects: 0, enbAccessRequests: 0, registryActs: 0, pendingScSyncs: 0 },
			currentAppointments: [],
			upcomingAppointments: [],
			actionQueue: { needsQuote: 0, quoteSent: 0, needsReassignment: 0, awaitingClientReassignment: 0, pendingEnbAccess: 0, pendingScSyncs: 0 },
			enpWorkload: [],
		},
	}),
}))

describe("SecretaryConsoleContent", () => {
	it("renders selected-date overview controls", () => {
		render(<SecretaryConsoleContent />)
		expect(screen.getByRole("button", { name: "Previous Day" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Tomorrow" })).toBeInTheDocument()
		expect(screen.getByLabelText("Selected Date")).toHaveValue("2026-09-07")
	})
})
```

- [ ] **Step 2: Run the failing web test**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 3: Implement date state and query input**

In `SecretaryConsoleContent`, add:

```tsx
const router = useRouter()
const pathname = usePathname()
const searchParams = useSearchParams()
const selectedDate = selectedOverviewDateFromSearch(searchParams)
const requestedEnpUserId = searchParams.get("enpUserId") ?? "all"
const [enpUserId, setEnpUserId] = React.useState<string>(requestedEnpUserId)
const overviewInput =
	enpUserId === "all"
		? { from: selectedDate, to: selectedDate }
		: { enpUserId, from: selectedDate, to: selectedDate }
const overviewQ = useSecretaryOverviewQuery(overviewInput)
```

Add date navigation:

```tsx
function replaceOverviewDate(nextDate: string, nextEnpUserId = enpUserId) {
	const qs = secretaryOverviewSearchParams({ date: nextDate, enpUserId: nextEnpUserId }).toString()
	router.replace(`${pathname}?${qs}`, { scroll: false })
}
```

Render a compact toolbar with icon buttons and a native date input:

```tsx
<div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
	<div className="space-y-1.5">
		<label htmlFor="secretary-overview-date" className="text-muted-foreground text-xs font-medium">
			Selected Date
		</label>
		<Input
			id="secretary-overview-date"
			type="date"
			value={selectedDate}
			onChange={event => replaceOverviewDate(event.target.value)}
			className="h-9 w-full sm:w-44"
		/>
	</div>
	<div className="flex flex-wrap gap-2">
		<Button type="button" variant="outline" size="sm" aria-label="Previous Day" onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, -1))}>
			Previous
		</Button>
		<Button type="button" variant="outline" size="sm" onClick={() => replaceOverviewDate(todayYmd())}>
			Today
		</Button>
		<Button type="button" variant="outline" size="sm" aria-label="Next Day" onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, 1))}>
			Next
		</Button>
		<Button type="button" variant="outline" size="sm" onClick={() => replaceOverviewDate(addDaysToYmd(todayYmd(), 1))}>
			Tomorrow
		</Button>
	</div>
</div>
```

- [ ] **Step 4: Verify web test passes**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/secretary/components/secretary-console-content.tsx apps/web/features/secretary/components/secretary-console-content.test.tsx
git commit -m "feat: add secretary overview date controls"
```

---

### Task 5: Replace Card-Only Overview With Daily Agenda

**Files:**
- Modify: `apps/web/features/secretary/components/secretary-console-content.tsx`
- Modify: `apps/web/features/secretary/components/secretary-console-content.test.tsx`

**Interfaces:**
- Consumes: `overview.currentAppointments`
- Consumes: `overview.upcomingAppointments`
- Produces: accessible appointment agenda table

- [ ] **Step 1: Add failing test for agenda rows**

```tsx
it("renders current and upcoming appointment rows", () => {
	render(<SecretaryConsoleContent />)

	expect(screen.getByRole("heading", { name: "Current Appointments" })).toBeInTheDocument()
	expect(screen.getByRole("heading", { name: "Selected-Date Agenda" })).toBeInTheDocument()
	expect(screen.getByText("Affidavit")).toBeInTheDocument()
	expect(screen.getByText("ENP One")).toBeInTheDocument()
	expect(screen.getByText("Remote")).toBeInTheDocument()
})
```

Update the mock overview data in the test to include one upcoming appointment:

```ts
upcomingAppointments: [
	{
		id: "appt-1",
		enpUserId: "enp-1",
		enpName: "ENP One",
		clientUserId: "client-1",
		title: "Affidavit",
		status: "confirmed",
		scheduledAt: "2026-09-07T02:00:00.000Z",
		durationMinutes: 30,
		sessionMode: "remote",
		notarizationType: "jurat",
		files: [],
		createdAt: "2026-09-01T00:00:00.000Z",
	},
]
```

- [ ] **Step 2: Run failing web test**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 3: Add formatting helpers inside `secretary-console-content.tsx`**

```tsx
function formatTime(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value.slice(11, 16)
	return new Intl.DateTimeFormat(undefined, {
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function sessionModeLabel(value: string): string {
	if (value === "remote") return "Remote"
	if (value === "in_person") return "In Person"
	return "Hybrid"
}
```

- [ ] **Step 4: Render agenda table as primary content**

Add a `SecretaryAppointmentsAgenda` component in the same file:

```tsx
function SecretaryAppointmentsAgenda({
	rows,
	loading,
}: {
	rows: SecretaryOverview["upcomingAppointments"]
	loading: boolean
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Selected-Date Agenda</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Time</TableHead>
							<TableHead>Title</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Mode</TableHead>
							<TableHead>Documents</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(row => (
							<TableRow key={row.id}>
								<TableCell className="font-medium tabular-nums">{formatTime(row.scheduledAt)}</TableCell>
								<TableCell className="max-w-64 truncate">{row.title}</TableCell>
								<TableCell>{row.enpName}</TableCell>
								<TableCell><Badge variant="secondary">{row.status}</Badge></TableCell>
								<TableCell>{sessionModeLabel(row.sessionMode)}</TableCell>
								<TableCell className="tabular-nums">{row.files.length}</TableCell>
							</TableRow>
						))}
						{!loading && rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
									No appointments scheduled for this date.
								</TableCell>
							</TableRow>
						) : null}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 5: Verify web test passes**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/secretary/components/secretary-console-content.tsx apps/web/features/secretary/components/secretary-console-content.test.tsx
git commit -m "feat: show secretary daily appointment agenda"
```

---

### Task 6: Add Action Queue And ENP Workload Sections

**Files:**
- Modify: `apps/web/features/secretary/components/secretary-console-content.tsx`
- Modify: `apps/web/features/secretary/components/secretary-console-content.test.tsx`

**Interfaces:**
- Consumes: `overview.actionQueue`
- Consumes: `overview.enpWorkload`
- Produces: compact queue summary with links into existing secretary sections

- [ ] **Step 1: Add failing test for action queue**

```tsx
it("renders secretary action queue counts", () => {
	render(<SecretaryConsoleContent />)

	expect(screen.getByText("Needs Quote")).toBeInTheDocument()
	expect(screen.getByText("Quote Sent")).toBeInTheDocument()
	expect(screen.getByText("Needs Reassignment")).toBeInTheDocument()
	expect(screen.getByText("ENB Access Pending")).toBeInTheDocument()
})
```

- [ ] **Step 2: Run failing web test**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 3: Render queue links**

Add a `SecretaryActionQueue` component:

```tsx
const ACTION_LINKS = [
	["Needs Quote", "needsQuote", "/secretary/requests"],
	["Quote Sent", "quoteSent", "/secretary/requests?view=quote_sent"],
	["Needs Reassignment", "needsReassignment", "/secretary/requests?view=cancelled"],
	["Awaiting Client", "awaitingClientReassignment", "/secretary/requests?view=cancelled"],
	["ENB Access Pending", "pendingEnbAccess", "/secretary/enb-access"],
	["SC Sync Failed", "pendingScSyncs", "/secretary/registry"],
] as const
```

```tsx
function SecretaryActionQueue({
	queue,
}: {
	queue: SecretaryOverview["actionQueue"] | undefined
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Action Queue</CardTitle>
			</CardHeader>
			<CardContent className="grid gap-2 sm:grid-cols-2">
				{ACTION_LINKS.map(([label, key, href]) => (
					<Link
						key={key}
						href={href as Route}
						className="hover:bg-muted focus-visible:ring-ring flex items-center justify-between rounded-md border p-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
					>
						<span>{label}</span>
						<span className="font-semibold tabular-nums">{queue?.[key] ?? 0}</span>
					</Link>
				))}
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 4: Render ENP workload table**

Add a `SecretaryEnpWorkload` component:

```tsx
function SecretaryEnpWorkload({
	rows,
}: {
	rows: SecretaryOverview["enpWorkload"] | undefined
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>ENP Workload</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>ENP</TableHead>
							<TableHead>Appointments</TableHead>
							<TableHead>In Session</TableHead>
							<TableHead>Reviews</TableHead>
							<TableHead>Reassignment</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{(rows ?? []).map(row => (
							<TableRow key={row.enpUserId}>
								<TableCell>{row.enpName}</TableCell>
								<TableCell className="tabular-nums">{row.appointments}</TableCell>
								<TableCell className="tabular-nums">{row.inSession}</TableCell>
								<TableCell className="tabular-nums">{row.documentReviews}</TableCell>
								<TableCell className="tabular-nums">{row.needsReassignment}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 5: Verify web test passes**

```bash
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/secretary/components/secretary-console-content.tsx apps/web/features/secretary/components/secretary-console-content.test.tsx
git commit -m "feat: show secretary action queues and ENP workload"
```

---

### Task 7: Final Verification

**Files:**
- Verify: `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- Verify: `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Verify: `apps/web/features/secretary/components/secretary-console-content.tsx`

**Interfaces:**
- Consumes: all prior task outputs
- Produces: verified end-to-end secretary overview implementation

- [ ] **Step 1: Run focused tests**

```bash
pnpm --filter @repo/contracts test secretary.schema.test.ts
pnpm --filter backend test secretary.service.spec.ts
pnpm --filter @repo/web exec vitest run --reporter=verbose features/secretary/lib/secretary-overview-date.test.ts features/secretary/components/secretary-console-content.test.tsx
```

- [ ] **Step 2: Run typechecks**

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter backend typecheck
pnpm --filter @repo/web typecheck
```

- [ ] **Step 3: Manual browser check**

Start web/backend as needed:

```bash
pnpm dev
```

Verify:
- `/secretary` loads for a secretary account.
- Today/Tomorrow/previous/next controls update the URL.
- ENP filter updates the URL and scopes data.
- The agenda shows selected-date appointments.
- Empty selected dates show a clear empty state.
- Action queue links route to the right existing secretary pages.
- Mobile width does not overlap controls or table content.

- [ ] **Step 4: Commit final verification fixes**

```bash
git add apps/web/features/secretary packages/contracts/src/modules/v1/secretary apps/backend/src/modules/v1/secretary
git commit -m "test: verify secretary overview workflow"
```

---

## Self-Review

- Spec coverage: selected date, appointment agenda, ENP filtering, action queues, timestamp labels, and existing route preservation are covered.
- Placeholder scan: no task contains `TBD`, `TODO`, or unspecified implementation steps.
- Type consistency: all new frontend and backend references use `SecretaryOverview`, `SecretaryAppointment`, and existing secretary hook/service names.
