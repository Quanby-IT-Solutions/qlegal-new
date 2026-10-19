"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { TICKET_STATUS_GROUPS, type TicketStatusGroup } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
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
import { useMyTicketQuery, useMyTicketsQuery } from "@/features/tickets/api/tickets.hooks"
import { SubmitTicketDialog } from "@/features/tickets/components/submit-ticket-dialog"
import { TicketAnalyticsSummary } from "@/features/tickets/components/ticket-analytics-summary"
import { UserTicketDetail } from "@/features/tickets/components/user-ticket-detail"
import { UserTicketTable } from "@/features/tickets/components/user-ticket-table"

const PAGE_SIZE = 20

function isNotFoundError(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"status" in error &&
		(error as { status?: unknown }).status === 404
	)
}

function isHistoryStatus(status: string | undefined): boolean {
	return status === "resolved" || status === "closed"
}

function TicketTableSkeleton() {
	return (
		<div className="overflow-hidden rounded-xl border">
			<Table>
				<TableHeader>
					<TableRow className="bg-muted/35">
						<TableHead className="px-4">Ticket</TableHead>
						<TableHead className="px-4">Status</TableHead>
						<TableHead className="px-4">Category</TableHead>
						<TableHead className="px-4">Updated</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{Array.from({ length: 5 }).map((_, index) => (
						<TableRow key={index}>
							<TableCell className="px-4 py-3">
								<Skeleton className="h-4 w-28" />
								<Skeleton className="mt-2 h-4 w-40" />
							</TableCell>
							<TableCell className="px-4 py-3">
								<Skeleton className="h-4 w-20" />
							</TableCell>
							<TableCell className="px-4 py-3">
								<Skeleton className="h-4 w-24" />
							</TableCell>
							<TableCell className="px-4 py-3">
								<Skeleton className="h-4 w-24" />
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	)
}

export function SubmitTicketContent() {
	const searchParams = useSearchParams()
	const [page, setPage] = React.useState(0)
	const [statusGroup, setStatusGroup] = React.useState<TicketStatusGroup>("active")
	const [selectedTicketId, setSelectedTicketId] = React.useState<number | null>(null)
	const [dialogOpen, setDialogOpen] = React.useState(false)
	const didAutoSelectRef = React.useRef(false)
	const didSyncGroupFromDeepLinkRef = React.useRef(false)
	const ticketsQ = useMyTicketsQuery({
		limit: PAGE_SIZE,
		offset: page * PAGE_SIZE,
		statusGroup,
	})
	const tickets = ticketsQ.data?.items ?? []
	const total = ticketsQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = (page + 1) * PAGE_SIZE < total
	const ticketIdParam = searchParams.get("ticketId")
	const requestedTicketId =
		ticketIdParam && /^\d+$/.test(ticketIdParam) && Number(ticketIdParam) > 0
			? Number(ticketIdParam)
			: null
	const requestedTicketQ = useMyTicketQuery(requestedTicketId)

	React.useEffect(() => {
		if (didSyncGroupFromDeepLinkRef.current || !requestedTicketQ.data) return
		didSyncGroupFromDeepLinkRef.current = true
		const nextGroup = isHistoryStatus(requestedTicketQ.data.status) ? "history" : "active"
		setStatusGroup(nextGroup)
		setPage(0)
	}, [requestedTicketQ.data])

	React.useEffect(() => {
		if (didAutoSelectRef.current || !ticketsQ.isSuccess || selectedTicketId !== null) return

		if (requestedTicketId !== null) {
			if (requestedTicketQ.isPending) return
			if (requestedTicketQ.data) {
				didAutoSelectRef.current = true
				setSelectedTicketId(requestedTicketQ.data.id)
				return
			}
			if (!isNotFoundError(requestedTicketQ.error)) {
				didAutoSelectRef.current = true
				setSelectedTicketId(requestedTicketId)
				return
			}
		}

		const selectedTicket = ticketsQ.data.items[0]
		if (!selectedTicket) return
		didAutoSelectRef.current = true
		setSelectedTicketId(selectedTicket.id)
	}, [
		requestedTicketId,
		requestedTicketQ.data,
		requestedTicketQ.error,
		requestedTicketQ.isPending,
		selectedTicketId,
		ticketsQ.data,
		ticketsQ.isSuccess,
	])

	React.useEffect(() => {
		if (selectedTicketId === null) return
		if (tickets.some(ticket => ticket.id === selectedTicketId)) return
		if (requestedTicketId === selectedTicketId) return
		setSelectedTicketId(tickets[0]?.id ?? null)
	}, [requestedTicketId, selectedTicketId, tickets])

	function onStatusGroupChange(nextGroup: string) {
		const group = nextGroup as TicketStatusGroup
		setStatusGroup(group)
		setPage(0)
		didAutoSelectRef.current = false
		setSelectedTicketId(null)
	}

	const newTicketButton = (
		<SubmitTicketDialog
			open={dialogOpen}
			onOpenChange={setDialogOpen}
			onSubmitted={ticket => {
				setStatusGroup("active")
				setPage(0)
				setSelectedTicketId(ticket.id)
			}}
		>
			<Button type="button" className="gap-1.5">
				<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
				New ticket
			</Button>
		</SubmitTicketDialog>
	)

	const emptyMessage =
		statusGroup === "history"
			? "No resolved or closed tickets yet."
			: "No active tickets. Use New ticket to open a support request."

	return (
		<section className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-normal">Support tickets</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Submit a ticket and review updates from {brand.shortName} support.
					</p>
				</div>
				{newTicketButton}
			</header>

			<TicketAnalyticsSummary />

			<section aria-label="Submitted tickets" className="space-y-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 className="text-base font-semibold tracking-normal">
							{statusGroup === "active" ? "Active tickets" : "Ticket history"}
						</h2>
						<p className="text-muted-foreground mt-0.5 text-xs">
							{statusGroup === "active"
								? `Showing ${TICKET_STATUS_GROUPS.active.map(status => status.replaceAll("_", " ")).join(" and ")} tickets.`
								: "Resolved and closed tickets kept for your records."}
						</p>
					</div>
					<Tabs value={statusGroup} onValueChange={onStatusGroupChange}>
						<TabsList aria-label="Ticket list">
							<TabsTrigger value="active">Active</TabsTrigger>
							<TabsTrigger value="history">History</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>

				{ticketsQ.isPending ? (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)] lg:items-start">
						<TicketTableSkeleton />
						<aside className="bg-card rounded-xl border p-5">
							<div className="space-y-4">
								<Skeleton className="h-6 w-32" />
								<Skeleton className="h-20 w-full" />
								<Skeleton className="h-32 w-full" />
							</div>
						</aside>
					</div>
				) : ticketsQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{ticketsQ.error instanceof Error ? ticketsQ.error.message : "Could not load tickets."}
					</p>
				) : tickets.length === 0 ? (
					<div className="bg-card text-card-foreground rounded-xl border p-6">
						<p className="text-muted-foreground text-sm">{emptyMessage}</p>
					</div>
				) : (
					<div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)] lg:items-start">
						<div className="min-w-0 space-y-4">
							<UserTicketTable
								tickets={tickets}
								selectedTicketId={selectedTicketId}
								onSelectTicket={setSelectedTicketId}
							/>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<p className="text-muted-foreground text-xs">
									Showing {page * PAGE_SIZE + 1}-
									{Math.min(page * PAGE_SIZE + tickets.length, total)} of {total}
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
						</div>
						<UserTicketDetail ticketId={selectedTicketId} />
					</div>
				)}
			</section>
		</section>
	)
}
