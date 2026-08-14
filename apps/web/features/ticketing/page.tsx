"use client"

import * as React from "react"
import { Add01Icon, FileEditFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { useTicketingTicketsQuery } from "@/features/ticketing/api/ticketing.hooks"
import { TicketingDetailsDialog } from "@/features/ticketing/components/ticketing-details-dialog"
import { TicketingTable } from "@/features/ticketing/components/ticketing-table"
import { TicketingTicketDialog } from "@/features/ticketing/components/ticketing-ticket-dialog"
import { TICKETING_PROJECT, type TicketingTicket } from "@/features/ticketing/lib/ticketing"

function TicketingPageSkeleton() {
	return (
		<div className="space-y-6" aria-label="Loading Ticketing workspace" role="status">
			<div className="space-y-3">
				<div className="bg-muted h-5 w-32 animate-pulse rounded" />
				<div className="bg-muted h-9 w-72 max-w-full animate-pulse rounded" />
				<div className="bg-muted h-5 w-96 max-w-full animate-pulse rounded" />
			</div>
			<div className="bg-muted/60 h-80 animate-pulse rounded-xl" />
			<span className="sr-only">Loading tickets…</span>
		</div>
	)
}

export function TicketingPage() {
	const ticketsQuery = useTicketingTicketsQuery()
	const [createOpen, setCreateOpen] = React.useState(false)
	const [editTicket, setEditTicket] = React.useState<TicketingTicket | null>(null)
	const [detailsTicket, setDetailsTicket] = React.useState<TicketingTicket | null>(null)
	const tickets = ticketsQuery.data?.tickets ?? []
	const project = ticketsQuery.data?.project ?? TICKETING_PROJECT

	if (ticketsQuery.isPending) return <TicketingPageSkeleton />

	if (ticketsQuery.isError) {
		return (
			<div className="mx-auto flex min-h-[24rem] max-w-2xl items-center justify-center">
				<div className="bg-card w-full rounded-xl border p-8 text-center shadow-sm">
					<span className="bg-destructive/10 text-destructive mx-auto mb-4 flex size-12 items-center justify-center rounded-xl">
						<HugeiconsIcon icon={FileEditFreeIcons} className="size-6" strokeWidth={2} />
					</span>
					<h1 className="text-lg font-semibold">Ticketing is unavailable</h1>
					<p className="text-muted-foreground mt-2 text-sm">
						{ticketsQuery.error instanceof Error
							? ticketsQuery.error.message
							: "The QLegal ticket queue could not be loaded."}
					</p>
					<Button
						className="mt-5"
						type="button"
						variant="outline"
						onClick={() => void ticketsQuery.refetch()}
					>
						Try again
					</Button>
				</div>
			</div>
		)
	}

	return (
		<div className="mx-auto w-full max-w-[100rem] space-y-6">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<div className="mb-2 flex items-center gap-2">
						<Badge variant="outline" className="font-mono">
							{project.code}
						</Badge>
						<span className="text-muted-foreground text-xs">
							{tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
						</span>
					</div>
					<h1 className="font-poppins text-2xl font-semibold tracking-tight sm:text-3xl">
						{project.title}
					</h1>
					<p className="text-muted-foreground mt-1 text-sm">{TICKETING_PROJECT.description}</p>
				</div>
				<Button type="button" size="lg" onClick={() => setCreateOpen(true)}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
					New {project.code} ticket
				</Button>
			</div>

			<TicketingTable
				tickets={tickets}
				onView={setDetailsTicket}
				onEdit={setEditTicket}
				onRefresh={() => void ticketsQuery.refetch()}
				isRefreshing={ticketsQuery.isFetching}
			/>

			{createOpen ? (
				<TicketingTicketDialog key="create-ticket" open={createOpen} onOpenChange={setCreateOpen} />
			) : null}

			{editTicket ? (
				<TicketingTicketDialog
					key={editTicket.id}
					open
					ticket={editTicket}
					onOpenChange={open => {
						if (!open) setEditTicket(null)
					}}
				/>
			) : null}

			<TicketingDetailsDialog
				ticket={detailsTicket}
				open={Boolean(detailsTicket)}
				onOpenChange={open => {
					if (!open) setDetailsTicket(null)
				}}
				onEdit={setEditTicket}
			/>
		</div>
	)
}
