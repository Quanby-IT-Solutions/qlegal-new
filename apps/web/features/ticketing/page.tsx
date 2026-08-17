"use client"

import * as React from "react"
import { Add01Icon, FileEditFreeIcons, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	useResolveTicketingEditMutation,
	useTicketingTicketsQuery,
} from "@/features/ticketing/api/ticketing.hooks"
import { TicketingDetailsDialog } from "@/features/ticketing/components/ticketing-details-dialog"
import { TicketingTable } from "@/features/ticketing/components/ticketing-table"
import { TicketingTicketDialog } from "@/features/ticketing/components/ticketing-ticket-dialog"
import {
	TICKETING_PROJECT,
	ticketingErrorMessage,
	type TicketingTicket,
} from "@/features/ticketing/lib/ticketing"

type TicketingOverlay =
	| { type: "create" }
	| { type: "details"; ticket: TicketingTicket; initialEditing: boolean }
	| { type: "simple-edit"; ticket: TicketingTicket }
	| { type: "resolving-edit"; ticket: TicketingTicket }
	| { type: "edit-error"; ticket: TicketingTicket; message: string }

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

function TicketingEditResolutionDialog({
	state,
	onClose,
	onRetry,
}: {
	state: Extract<TicketingOverlay, { type: "resolving-edit" | "edit-error" }>
	onClose: () => void
	onRetry: (ticket: TicketingTicket) => void
}) {
	const isResolving = state.type === "resolving-edit"

	return (
		<Dialog open onOpenChange={open => !open && onClose()}>
			<DialogContent className="max-w-[calc(100%-1rem)] sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{isResolving ? "Preparing the editor" : "Could not open the editor"}
					</DialogTitle>
					<DialogDescription>
						{isResolving
							? `Checking ticket #${state.ticket.ticketNumber} for conversation activity.`
							: `Ticket #${state.ticket.ticketNumber} is still unchanged.`}
					</DialogDescription>
				</DialogHeader>

				{isResolving ? (
					<div
						className="text-muted-foreground flex items-center gap-3 rounded-lg border p-4 text-sm"
						role="status"
					>
						<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" strokeWidth={2} />
						Loading the latest ticket and comments…
					</div>
				) : (
					<div
						className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-4 text-sm"
						role="alert"
					>
						{state.message}
					</div>
				)}

				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						Cancel
					</Button>
					{isResolving ? null : (
						<Button type="button" onClick={() => onRetry(state.ticket)}>
							Try again
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

export function TicketingPage() {
	const ticketsQuery = useTicketingTicketsQuery()
	const resolveEdit = useResolveTicketingEditMutation()
	const editRequestId = React.useRef(0)
	const [overlay, setOverlay] = React.useState<TicketingOverlay | null>(null)
	const tickets = ticketsQuery.data?.tickets ?? []
	const project = ticketsQuery.data?.project ?? TICKETING_PROJECT

	async function openEditor(ticket: TicketingTicket) {
		const requestId = ++editRequestId.current
		setOverlay({ type: "resolving-edit", ticket })

		try {
			const result = await resolveEdit.mutateAsync(ticket.id)
			setOverlay(current => {
				if (
					requestId !== editRequestId.current ||
					current?.type !== "resolving-edit" ||
					current.ticket.id !== ticket.id
				)
					return current
				return result.comments.length > 0
					? { type: "details", ticket: result.ticket, initialEditing: true }
					: { type: "simple-edit", ticket: result.ticket }
			})
		} catch (error) {
			setOverlay(current => {
				if (
					requestId !== editRequestId.current ||
					current?.type !== "resolving-edit" ||
					current.ticket.id !== ticket.id
				)
					return current
				return {
					type: "edit-error",
					ticket,
					message: ticketingErrorMessage(
						error,
						"The latest ticket and comments could not be loaded. Try again before editing."
					),
				}
			})
		}
	}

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
				<Button type="button" size="lg" onClick={() => setOverlay({ type: "create" })}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
					New {project.code} ticket
				</Button>
			</div>

			<TicketingTable
				tickets={tickets}
				onView={ticket => setOverlay({ type: "details", ticket, initialEditing: false })}
				onEdit={ticket => void openEditor(ticket)}
				onRefresh={() => void ticketsQuery.refetch()}
				isRefreshing={ticketsQuery.isFetching}
			/>

			{overlay?.type === "create" ? (
				<TicketingTicketDialog open onOpenChange={open => !open && setOverlay(null)} />
			) : null}

			{overlay?.type === "simple-edit" ? (
				<TicketingTicketDialog
					key={overlay.ticket.id}
					open
					ticket={overlay.ticket}
					onOpenChange={open => !open && setOverlay(null)}
				/>
			) : null}

			{overlay?.type === "details" ? (
				<TicketingDetailsDialog
					key={`${overlay.ticket.id}-${overlay.initialEditing ? "edit" : "view"}`}
					ticket={overlay.ticket}
					open
					initialEditing={overlay.initialEditing}
					onOpenChange={open => !open && setOverlay(null)}
					onSimpleEdit={ticket => setOverlay({ type: "simple-edit", ticket })}
				/>
			) : null}

			{overlay?.type === "resolving-edit" || overlay?.type === "edit-error" ? (
				<TicketingEditResolutionDialog
					state={overlay}
					onClose={() => setOverlay(null)}
					onRetry={ticket => void openEditor(ticket)}
				/>
			) : null}
		</div>
	)
}
