"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	TicketCategoryMetadata,
	TICKET_STATUS_GROUPS,
	type AdminListTicketsInput,
	type AdminListTicketsResult,
	type AdminTicket,
	type AdminTicketAnalyticsResult,
	type TicketStatusGroup,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { RadioDropdown } from "@/core/components/radio-dropdown"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import {
	useAdminTicketAnalyticsQuery,
	useAdminTicketsQuery,
	useMarkAdminTicketViewedMutation,
} from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 20

type TicketStatus = AdminTicket["status"]
type TicketPriority = AdminTicket["priority"]
type TicketCategory = AdminTicket["category"]

type TicketStatusFilter = TicketStatus | "all"
type TicketPriorityFilter = TicketPriority | "all"
type TicketCategoryFilter = TicketCategory | "all"
type TicketReadStatusFilter = "all" | "unread" | "viewed"

const STATUS_SUMMARY = [
	{
		key: "received",
		label: "Received",
		description: "Fresh tickets waiting for first response",
		dotClass: "bg-violet-500",
		barClass: "bg-[var(--chart-2)]",
		textClass: "text-violet-700 dark:text-violet-300",
	},
	{
		key: "inProgress",
		label: "In progress",
		description: "Tickets currently being worked on",
		dotClass: "bg-primary",
		barClass: "bg-primary",
		textClass: "text-primary",
	},
	{
		key: "resolved",
		label: "Resolved",
		description: "Marked resolved by support",
		dotClass: "bg-emerald-500",
		barClass: "bg-[var(--chart-1)]",
		textClass: "text-emerald-700 dark:text-emerald-300",
	},
	{
		key: "closed",
		label: "Closed",
		description: "Completed tickets",
		dotClass: "bg-stone-500",
		barClass: "bg-muted-foreground",
		textClass: "text-stone-700 dark:text-stone-300",
	},
] as const

function statusOptionsForGroup(group: TicketStatusGroup): TicketStatusFilter[] {
	return ["all", ...TICKET_STATUS_GROUPS[group]]
}

const PRIORITY_OPTIONS: TicketPriorityFilter[] = ["all", "low", "medium", "high", "urgent"]
const CATEGORY_OPTIONS: TicketCategoryFilter[] = [
	"all",
	...(Object.keys(TicketCategoryMetadata) as TicketCategory[]),
]
const READ_STATUS_OPTIONS: TicketReadStatusFilter[] = ["all", "unread", "viewed"]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function formatTrendDay(value: string): string {
	return new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, {
		timeZone: "UTC",
		month: "short",
		day: "numeric",
	})
}

type AnalyticsRangeDays = 7 | 30 | 90

function getAnalyticsRange(days: AnalyticsRangeDays) {
	const to = new Date()
	const from = new Date(to)
	from.setUTCDate(from.getUTCDate() - (days - 1))
	return {
		from: from.toISOString().slice(0, 10),
		to: to.toISOString().slice(0, 10),
	}
}

function RecentVolumePanel({ trend }: { trend: AdminTicketAnalyticsResult["trend"] }) {
	const points = trend.slice(-7)
	const maxSubmitted = Math.max(...points.map(point => point.submitted), 1)
	const submittedTotal = points.reduce((total, point) => total + point.submitted, 0)

	return (
		<section aria-label="Recent ticket volume">
			<Card className="h-full gap-0 py-0 shadow-none">
				<CardHeader className="px-4 pt-4 pb-2">
					<CardTitle className="text-base">Recent volume</CardTitle>
					<CardDescription>
						{submittedTotal.toLocaleString()} tickets in the selected range
					</CardDescription>
				</CardHeader>
				<CardContent className="px-4 pb-4">
					<div className="flex h-32 items-end gap-2 sm:gap-4">
						{points.map(point => {
							const height = point.submitted
								? Math.max(14, (point.submitted / maxSubmitted) * 100)
								: 5

							return (
								<div key={point.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
									<span className="text-muted-foreground text-[0.65rem] tabular-nums">
										{point.submitted}
									</span>
									<div className="flex h-20 items-end">
										<div
											className="bg-primary w-2.5 rounded-t-md sm:w-3"
											style={{ height: `${height}%` }}
											aria-label={`${point.submitted} tickets on ${formatTrendDay(point.date)}`}
										/>
									</div>
									<span className="text-muted-foreground truncate text-[0.62rem]">
										{formatTrendDay(point.date)}
									</span>
								</div>
							)
						})}
					</div>
				</CardContent>
			</Card>
		</section>
	)
}

function TicketStatusBreakdownPanel({
	breakdown,
}: {
	breakdown: AdminTicketAnalyticsResult["statusBreakdown"]
}) {
	const countByStatus = new Map(breakdown.map(item => [item.key, item.count]))
	const rows = STATUS_SUMMARY.map(summary => {
		const status = summary.key === "inProgress" ? "in_progress" : summary.key
		return { ...summary, count: countByStatus.get(status) ?? 0 }
	})
	const maxCount = Math.max(...rows.map(row => row.count), 1)

	return (
		<section aria-label="Ticket status breakdown">
			<Card className="h-full gap-0 py-0 shadow-none">
				<CardHeader className="px-4 pt-4 pb-2">
					<CardTitle className="text-base">Breakdown</CardTitle>
					<CardDescription>Tickets by current support status</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3 px-4 pb-5">
					{rows.map(row => (
						<div key={row.key} className="space-y-1.5">
							<div className="flex items-center justify-between gap-3 text-sm">
								<span className={cn("font-medium", row.textClass)}>{row.label}</span>
								<span className="text-muted-foreground tabular-nums">{row.count}</span>
							</div>
							<div className="bg-muted h-2 overflow-hidden rounded-full">
								<div
									className={cn("h-full rounded-full", row.barClass)}
									style={{ width: `${(row.count / maxCount) * 100}%` }}
								/>
							</div>
						</div>
					))}
				</CardContent>
			</Card>
		</section>
	)
}

function TicketAnalyticsPanels({
	query,
}: {
	query: ReturnType<typeof useAdminTicketAnalyticsQuery>
}) {
	if (query.isPending) {
		return (
			<div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
				<Skeleton className="bg-muted h-56 rounded-xl" />
				<Skeleton className="bg-muted h-56 rounded-xl" />
			</div>
		)
	}

	if (query.isError || !query.data) {
		return (
			<p
				className="border-border bg-card text-muted-foreground rounded-xl p-5 text-sm"
				role="status"
			>
				Ticket activity insights are unavailable right now.
			</p>
		)
	}

	return (
		<div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
			<RecentVolumePanel trend={query.data.trend} />
			<TicketStatusBreakdownPanel breakdown={query.data.statusBreakdown} />
		</div>
	)
}

function statusTone(status: TicketStatus) {
	switch (status) {
		case "received":
			return STATUS_SUMMARY[0]
		case "in_progress":
			return STATUS_SUMMARY[1]
		case "resolved":
			return STATUS_SUMMARY[2]
		case "closed":
			return STATUS_SUMMARY[3]
	}
}

function TicketStatusSummary({ counts }: { counts: AdminListTicketsResult["statusCounts"] }) {
	return (
		<section
			aria-label="Support ticket status summary"
			className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
		>
			{STATUS_SUMMARY.map(status => (
				<Card key={status.key} className="gap-0 py-0 shadow-none">
					<CardHeader className="gap-1 px-4 pt-4 pb-2">
						<CardDescription className="flex items-center gap-2 text-[0.7rem] font-semibold tracking-[0.08em] uppercase">
							<span className={cn("size-2 rounded-full", status.dotClass)} aria-hidden="true" />
							{status.label}
						</CardDescription>
						<CardTitle className="text-primary text-3xl font-semibold tabular-nums">
							{counts[status.key].toLocaleString()}
						</CardTitle>
					</CardHeader>
					<CardContent className="px-4 pb-4">
						<p className="text-muted-foreground text-xs leading-5">{status.description}</p>
					</CardContent>
				</Card>
			))}
		</section>
	)
}

function TicketStatusSummaryLoading() {
	return (
		<section
			aria-label="Loading support ticket status summary"
			className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
		>
			{STATUS_SUMMARY.map(status => (
				<Card key={status.key} className="gap-0 py-0 shadow-none">
					<CardHeader className="space-y-2 px-4 pt-4 pb-2">
						<Skeleton className="h-4 w-24" />
						<Skeleton className="h-8 w-16" />
					</CardHeader>
					<CardContent className="px-4 pb-4">
						<Skeleton className="h-3 w-40" />
					</CardContent>
				</Card>
			))}
		</section>
	)
}

export function adminTicketRowClass(ticket: AdminTicket) {
	if (ticket.isUnread) {
		return "border-l-primary bg-primary/5 hover:bg-primary/10 border-l-2"
	}
	return "hover:bg-muted/50"
}

export function AdminTicketsContent() {
	const router = useRouter()
	const markViewed = useMarkAdminTicketViewedMutation()
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [statusGroup, setStatusGroup] = React.useState<TicketStatusGroup>("active")
	const [status, setStatus] = React.useState<TicketStatusFilter>("all")
	const [priority, setPriority] = React.useState<TicketPriorityFilter>("all")
	const [category, setCategory] = React.useState<TicketCategoryFilter>("all")
	const [readStatus, setReadStatus] = React.useState<TicketReadStatusFilter>("all")
	const [viewingTicketId, setViewingTicketId] = React.useState<number | null>(null)
	const [filtersOpen, setFiltersOpen] = React.useState(true)
	const [analyticsDays, setAnalyticsDays] = React.useState<AnalyticsRangeDays>(30)

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const groupStatusOptions = statusOptionsForGroup(statusGroup)
	const ticketsInput = {
		limit: PAGE_SIZE,
		offset,
		statusGroup,
		...(query ? { q: query } : {}),
		...(status !== "all" ? { status } : {}),
		...(priority !== "all" ? { priority } : {}),
		...(category !== "all" ? { category } : {}),
		...(readStatus !== "all" ? { readStatus } : {}),
	} as AdminListTicketsInput
	const ticketsQ = useAdminTicketsQuery(ticketsInput)
	const analyticsRange = React.useMemo(() => getAnalyticsRange(analyticsDays), [analyticsDays])
	const analyticsQ = useAdminTicketAnalyticsQuery(analyticsRange)

	const items = ticketsQ.data?.items ?? []
	const total = ticketsQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + items.length, total)

	async function onViewTicket(ticket: AdminTicket) {
		setViewingTicketId(ticket.id)
		try {
			if (ticket.isUnread) {
				await markViewed.mutateAsync({ id: ticket.id })
			}
			router.push(`/admin/tickets/${ticket.id}`)
		} finally {
			setViewingTicketId(null)
		}
	}

	const hasActiveFilters =
		searchInput.trim().length > 0 ||
		status !== "all" ||
		priority !== "all" ||
		category !== "all" ||
		readStatus !== "all"

	function resetFilters() {
		setSearchInput("")
		setQuery("")
		setStatus("all")
		setPriority("all")
		setCategory("all")
		setReadStatus("all")
		setPage(0)
	}

	function onStatusGroupChange(nextGroup: string) {
		const group = nextGroup as TicketStatusGroup
		setStatusGroup(group)
		setPage(0)
		const allowedStatuses: readonly TicketStatus[] = TICKET_STATUS_GROUPS[group]
		if (status !== "all" && !allowedStatuses.includes(status)) {
			setStatus("all")
		}
	}

	return (
		<div className="space-y-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-normal">Support tickets</h1>
					<p className="text-muted-foreground mt-1 max-w-xl text-sm">
						Review, prioritize, and resolve support tickets submitted from the public form.
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => setFiltersOpen(open => !open)}
					>
						{filtersOpen ? "Hide filters" : "Filter"}
					</Button>
					<RadioDropdown
						value={String(analyticsDays)}
						onValueChange={value => setAnalyticsDays(Number(value) as AnalyticsRangeDays)}
						aria-label="Analytics range"
						menuLabel="Analytics range"
						triggerLabel={
							analyticsDays === 7
								? "Last 7 days"
								: analyticsDays === 90
									? "Last 90 days"
									: "Last 30 days"
						}
						triggerClassName="w-[8.5rem]"
						options={[
							{ value: "7", label: "Last 7 days" },
							{ value: "30", label: "Last 30 days" },
							{ value: "90", label: "Last 90 days" },
						]}
					/>
				</div>
			</header>

			{ticketsQ.isPending ? <TicketStatusSummaryLoading /> : null}
			{ticketsQ.data?.statusCounts ? (
				<TicketStatusSummary counts={ticketsQ.data.statusCounts} />
			) : null}

			<TicketAnalyticsPanels query={analyticsQ} />

			<Card className="gap-0 overflow-visible py-0 shadow-none">
				<CardHeader className="gap-3 border-b px-4 py-4 sm:px-5">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div className="space-y-1">
							<CardTitle className="text-base">
								{statusGroup === "active" ? "Active tickets" : "Ticket history"}
							</CardTitle>
							<CardDescription className="text-xs">
								{statusGroup === "active"
									? "Received and in-progress submissions awaiting support action."
									: "Resolved and closed tickets kept for reference."}
							</CardDescription>
						</div>
						<Tabs value={statusGroup} onValueChange={onStatusGroupChange}>
							<TabsList aria-label="Ticket queue">
								<TabsTrigger value="active">Active</TabsTrigger>
								<TabsTrigger value="history">History</TabsTrigger>
							</TabsList>
						</Tabs>
					</div>
				</CardHeader>
				{filtersOpen ? (
					<CardContent className="border-b p-3 sm:p-4">
						<div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_repeat(4,minmax(8rem,auto))_auto_auto]">
							<div className="relative md:col-span-2 xl:col-span-1">
								<HugeiconsIcon
									icon={Search01Icon}
									className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
									strokeWidth={2}
								/>
								<Input
									className="h-9 pl-9"
									placeholder="Search tickets, customers..."
									value={searchInput}
									onChange={e => setSearchInput(e.target.value)}
								/>
							</div>
							<RadioDropdown
								value={status}
								onValueChange={value => {
									setStatus(value as TicketStatusFilter)
									setPage(0)
								}}
								aria-label="Status"
								menuLabel="Status"
								triggerLabel={status === "all" ? "All statuses" : prettyLabel(status)}
								options={groupStatusOptions.map(option => ({
									value: option,
									label: option === "all" ? "All statuses" : prettyLabel(option),
								}))}
							/>
							<RadioDropdown
								value={category}
								onValueChange={value => {
									setCategory(value as TicketCategoryFilter)
									setPage(0)
								}}
								aria-label="Category"
								menuLabel="Category"
								triggerLabel={
									category === "all" ? "All categories" : TicketCategoryMetadata[category].label
								}
								options={CATEGORY_OPTIONS.map(option => ({
									value: option,
									label: option === "all" ? "All categories" : TicketCategoryMetadata[option].label,
								}))}
							/>
							<RadioDropdown
								value={priority}
								onValueChange={value => {
									setPriority(value as TicketPriorityFilter)
									setPage(0)
								}}
								aria-label="Priority"
								menuLabel="Priority"
								triggerLabel={priority === "all" ? "All priorities" : prettyLabel(priority)}
								options={PRIORITY_OPTIONS.map(option => ({
									value: option,
									label: option === "all" ? "All priorities" : prettyLabel(option),
								}))}
							/>
							<RadioDropdown
								value={readStatus}
								onValueChange={value => {
									setReadStatus(value as TicketReadStatusFilter)
									setPage(0)
								}}
								aria-label="Read status"
								menuLabel="Read status"
								triggerLabel={
									readStatus === "all" ? "All read statuses" : prettyLabel(readStatus)
								}
								options={READ_STATUS_OPTIONS.map(option => ({
									value: option,
									label: option === "all" ? "All read statuses" : prettyLabel(option),
								}))}
							/>
							<p className="text-muted-foreground flex items-center justify-start px-1 text-xs xl:justify-end">
								{items.length.toLocaleString()} of {total.toLocaleString()} tickets
							</p>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={!hasActiveFilters}
								onClick={resetFilters}
							>
								Reset filters
							</Button>
						</div>
					</CardContent>
				) : null}

				<CardContent className="p-0">
					{ticketsQ.isPending ? (
						<div className="space-y-2 p-4">
							<Skeleton className="h-12 w-full" />
							<Skeleton className="h-12 w-full" />
							<Skeleton className="h-12 w-full" />
						</div>
					) : ticketsQ.isError ? (
						<p className="text-destructive p-6 text-sm" role="alert">
							{ticketsQ.error instanceof Error
								? ticketsQ.error.message
								: "Could not load support tickets."}
						</p>
					) : items.length === 0 ? (
						<p className="text-muted-foreground p-6 text-sm">
							{statusGroup === "history"
								? "No resolved or closed tickets found."
								: "No active support tickets found."}
						</p>
					) : (
						<>
							<Table>
								<TableHeader>
									<TableRow className="bg-muted/35">
										<TableHead className="w-[40%] px-4 text-[0.68rem] tracking-[0.08em] uppercase">
											Ticket
										</TableHead>
										<TableHead className="w-[26%] px-4 text-[0.68rem] tracking-[0.08em] uppercase">
											Reporter
										</TableHead>
										<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
											Priority
										</TableHead>
										<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
											Status
										</TableHead>
										<TableHead className="px-4 text-right text-[0.68rem] tracking-[0.08em] uppercase">
											Action
										</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{items.map(ticket => (
										<TableRow key={ticket.id} className={adminTicketRowClass(ticket)}>
											<TableCell className="max-w-[32rem] px-4 py-3">
												<div className="flex min-w-0 items-start gap-3">
													<span
														className={cn(
															"mt-1.5 size-2 shrink-0 rounded-full",
															statusTone(ticket.status).dotClass
														)}
														aria-hidden="true"
													/>
													<div className="min-w-0">
														<div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
															<span className="text-muted-foreground text-[0.68rem] font-medium tracking-wide uppercase">
																{ticket.ticketCode}
															</span>
															<p className="truncate text-sm font-medium">{ticket.subject}</p>
														</div>
														<p className="text-muted-foreground truncate text-xs">
															{TicketCategoryMetadata[ticket.category].label} · {ticket.email}
														</p>
													</div>
												</div>
											</TableCell>
											<TableCell className="max-w-[18rem] px-4 py-3">
												<p className="truncate text-sm font-medium">{ticket.name}</p>
												<p className="text-muted-foreground truncate text-xs">
													{new Date(ticket.createdAt).toLocaleString()}
												</p>
											</TableCell>
											<TableCell className="px-4 py-3">
												<div className="flex items-center gap-2 text-sm">
													<span
														className={cn(
															"size-2 rounded-full",
															ticket.priority === "high" || ticket.priority === "urgent"
																? "bg-red-500"
																: ticket.priority === "medium"
																	? "bg-amber-500"
																	: "bg-stone-400"
														)}
														aria-hidden="true"
													/>
													<span className="capitalize">{prettyLabel(ticket.priority)}</span>
												</div>
											</TableCell>
											<TableCell className="px-4 py-3">
												<div
													data-testid={`ticket-status-${ticket.status}`}
													className={cn(
														"flex items-center gap-2 text-sm font-medium",
														statusTone(ticket.status).textClass
													)}
												>
													<span
														className={cn(
															"size-2 rounded-full",
															statusTone(ticket.status).dotClass
														)}
														aria-hidden="true"
													/>
													{prettyLabel(ticket.status)}
												</div>
											</TableCell>
											<TableCell className="px-4 py-3 text-right">
												<div className="flex items-center justify-end gap-2">
													<span className="text-muted-foreground text-xs">
														{ticket.isUnread ? "Unread" : "Viewed"}
													</span>
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={markViewed.isPending && viewingTicketId === ticket.id}
														onClick={() => void onViewTicket(ticket)}
													>
														{markViewed.isPending && viewingTicketId === ticket.id
															? "Viewing..."
															: "View"}
													</Button>
												</div>
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
							<div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3">
								<p className="text-muted-foreground text-xs">
									Showing {rangeStart}-{rangeEnd} of {total} tickets
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canPrev || ticketsQ.isFetching}
										onClick={() => setPage(prev => Math.max(0, prev - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canNext || ticketsQ.isFetching}
										onClick={() => setPage(prev => prev + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						</>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
