"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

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

function TicketTableSkeleton() {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Ticket number</TableHead>
					<TableHead>Subject</TableHead>
					<TableHead>Submitted date</TableHead>
					<TableHead>Priority</TableHead>
					<TableHead>Status</TableHead>
					<TableHead>Read state</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{Array.from({ length: 5 }).map((_, index) => (
					<TableRow key={index}>
						<TableCell>
							<Skeleton className="h-4 w-12" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-4 w-40" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-4 w-24" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-5 w-16" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-5 w-20" />
						</TableCell>
						<TableCell>
							<Skeleton className="h-5 w-16" />
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}

export function SubmitTicketContent() {
	const searchParams = useSearchParams()
	const [page, setPage] = React.useState(0)
	const [selectedTicketId, setSelectedTicketId] = React.useState<number | null>(null)
	const [dialogOpen, setDialogOpen] = React.useState(false)
	const didAutoSelectRef = React.useRef(false)
	const ticketsQ = useMyTicketsQuery({ limit: PAGE_SIZE, offset: page * PAGE_SIZE })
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

	return (
		<section className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
			<header>
				<div>
					<h1 className="text-2xl font-semibold tracking-normal">Support tickets</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Submit a ticket and review updates from QLegal support.
					</p>
				</div>
			</header>

			<TicketAnalyticsSummary />

			{ticketsQ.isPending ? (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
					<TicketTableSkeleton />
					<div className="border-border bg-card rounded-lg border p-4">
						<div className="space-y-4">
							<Skeleton className="h-6 w-32" />
							<Skeleton className="h-20 w-full" />
							<Skeleton className="h-32 w-full" />
						</div>
					</div>
				</div>
			) : ticketsQ.isError ? (
				<p className="text-destructive text-sm" role="alert">
					{ticketsQ.error instanceof Error ? ticketsQ.error.message : "Could not load tickets."}
				</p>
			) : tickets.length === 0 ? (
				<section
					aria-label="Submitted tickets"
					className="border-border bg-card text-card-foreground rounded-lg border p-6"
				>
					<div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-muted-foreground text-sm">No tickets yet.</p>
						<SubmitTicketDialog
							open={dialogOpen}
							onOpenChange={setDialogOpen}
							onSubmitted={ticket => setSelectedTicketId(ticket.id)}
						>
							<Button type="button">Submit ticket</Button>
						</SubmitTicketDialog>
					</div>
				</section>
			) : (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
					<section aria-label="Submitted tickets" className="min-w-0 space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<h2 className="text-base font-semibold tracking-normal">Submitted tickets</h2>
							<SubmitTicketDialog
								open={dialogOpen}
								onOpenChange={setDialogOpen}
								onSubmitted={ticket => setSelectedTicketId(ticket.id)}
							>
								<Button type="button">Submit ticket</Button>
							</SubmitTicketDialog>
						</div>
						<UserTicketTable
							tickets={tickets}
							selectedTicketId={selectedTicketId}
							onSelectTicket={setSelectedTicketId}
						/>
						<div className="flex flex-wrap items-center justify-between gap-3">
							<p className="text-muted-foreground text-xs">
								Showing {page * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE + tickets.length, total)}{" "}
								of {total}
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
					</section>
					<UserTicketDetail ticketId={selectedTicketId} />
				</div>
			)}
		</section>
	)
}
