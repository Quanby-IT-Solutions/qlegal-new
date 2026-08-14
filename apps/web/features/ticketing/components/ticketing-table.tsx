"use client"

import * as React from "react"
import {
	Delete02Icon,
	Edit02Icon,
	InboxIcon,
	MoreHorizontalCircle01Icon,
	RefreshIcon,
	Search01Icon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useDeleteTicketingTicketMutation } from "@/features/ticketing/api/ticketing.hooks"
import { TicketingInlineSelect } from "@/features/ticketing/components/ticketing-inline-select"
import { TicketingTypedConfirmDialog } from "@/features/ticketing/components/ticketing-typed-confirm-dialog"
import {
	formatTicketingDate,
	TICKETING_PRIORITY_OPTIONS,
	TICKETING_STATUS_OPTIONS,
	type TicketingPriority,
	type TicketingStatus,
	type TicketingTicket,
} from "@/features/ticketing/lib/ticketing"

const PAGE_SIZE = 10

function TicketActions({
	ticket,
	onView,
	onEdit,
}: {
	ticket: TicketingTicket
	onView: (ticket: TicketingTicket) => void
	onEdit: (ticket: TicketingTicket) => void
}) {
	const deleteTicket = useDeleteTicketingTicketMutation()
	const [deleteOpen, setDeleteOpen] = React.useState(false)

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={`Actions for ticket #${ticket.ticketNumber}`}
						/>
					}
				>
					<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-4" strokeWidth={2} />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" side="bottom" sideOffset={6} className="w-40">
					<DropdownMenuItem onClick={() => onView(ticket)}>
						<HugeiconsIcon icon={ViewIcon} className="size-4" strokeWidth={2} />
						View
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => onEdit(ticket)}>
						<HugeiconsIcon icon={Edit02Icon} className="size-4" strokeWidth={2} />
						Edit
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
						<HugeiconsIcon icon={Delete02Icon} className="size-4" strokeWidth={2} />
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<TicketingTypedConfirmDialog
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				title={`Delete ticket #${ticket.ticketNumber}?`}
				description="This permanently deletes the ticket, its comments, attachments, and history."
				actionLabel="Delete ticket"
				destructive
				isPending={deleteTicket.isPending}
				onConfirm={async () => {
					try {
						await deleteTicket.mutateAsync(ticket.id)
						setDeleteOpen(false)
						toast.success(`Ticket #${ticket.ticketNumber} deleted`)
					} catch (error) {
						toast.error(error instanceof Error ? error.message : "The ticket could not be deleted.")
					}
				}}
			/>
		</>
	)
}

export function TicketingTable({
	tickets,
	onView,
	onEdit,
	onRefresh,
	isRefreshing,
}: {
	tickets: TicketingTicket[]
	onView: (ticket: TicketingTicket) => void
	onEdit: (ticket: TicketingTicket) => void
	onRefresh: () => void
	isRefreshing: boolean
}) {
	const searchId = React.useId()
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<"all" | TicketingStatus>("all")
	const [priority, setPriority] = React.useState<"all" | TicketingPriority>("all")
	const [page, setPage] = React.useState(1)

	const filtered = React.useMemo(() => {
		const normalized = query.trim().toLocaleLowerCase().replace(/^#/, "")
		return tickets.filter(ticket => {
			if (status !== "all" && ticket.status !== status) return false
			if (priority !== "all" && ticket.priority !== priority) return false
			if (!normalized) return true
			return [
				ticket.ticketNumber,
				ticket.title,
				ticket.requesterName,
				ticket.category,
				ticket.status,
				ticket.priority,
			]
				.filter(Boolean)
				.join(" ")
				.toLocaleLowerCase()
				.includes(normalized)
		})
	}, [priority, query, status, tickets])

	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
	const currentPage = Math.min(page, pageCount)
	const first = filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
	const last = Math.min(currentPage * PAGE_SIZE, filtered.length)
	const visible = filtered.slice(first === 0 ? 0 : first - 1, last)

	React.useEffect(() => {
		if (page > pageCount) setPage(pageCount)
	}, [page, pageCount])

	return (
		<section
			aria-label="QLegal tickets"
			className="bg-card overflow-hidden rounded-xl border shadow-sm"
		>
			<div className="bg-muted/20 space-y-3 border-b p-4">
				<div className="flex flex-col gap-3 lg:flex-row lg:items-center">
					<div className="relative min-w-0 flex-1 lg:max-w-xl">
						<label className="sr-only" htmlFor={`${searchId}-search`}>
							Search tickets
						</label>
						<HugeiconsIcon
							icon={Search01Icon}
							className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
							strokeWidth={2}
						/>
						<Input
							id={`${searchId}-search`}
							type="search"
							value={query}
							className="bg-background pl-9"
							placeholder="Search tickets, requesters, or categories…"
							onChange={event => {
								setQuery(event.target.value)
								setPage(1)
							}}
						/>
					</div>
					<div className="grid grid-cols-2 gap-2 sm:flex">
						<Select
							value={status}
							onValueChange={value => {
								if (!value) return
								setStatus(value as "all" | TicketingStatus)
								setPage(1)
							}}
						>
							<SelectTrigger className="w-full sm:w-36" aria-label="Filter by status">
								{status === "all"
									? "All statuses"
									: status.charAt(0).toUpperCase() + status.slice(1)}
							</SelectTrigger>
							<SelectContent side="bottom" align="start" alignItemWithTrigger={false}>
								<SelectItem value="all">All statuses</SelectItem>
								{TICKETING_STATUS_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Select
							value={priority}
							onValueChange={value => {
								if (!value) return
								setPriority(value as "all" | TicketingPriority)
								setPage(1)
							}}
						>
							<SelectTrigger className="w-full sm:w-36" aria-label="Filter by priority">
								{priority === "all"
									? "All priorities"
									: priority.charAt(0).toUpperCase() + priority.slice(1)}
							</SelectTrigger>
							<SelectContent side="bottom" align="start" alignItemWithTrigger={false}>
								<SelectItem value="all">All priorities</SelectItem>
								{TICKETING_PRIORITY_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label="Refresh tickets"
							disabled={isRefreshing}
							onClick={onRefresh}
						>
							<HugeiconsIcon
								icon={RefreshIcon}
								className={isRefreshing ? "size-4 animate-spin" : "size-4"}
								strokeWidth={2}
							/>
						</Button>
					</div>
				</div>
				<p aria-live="polite" className="text-muted-foreground text-xs">
					{filtered.length === 0
						? "No tickets found."
						: `Showing ${first}–${last} of ${filtered.length} ${filtered.length === 1 ? "ticket" : "tickets"}.`}
				</p>
			</div>

			{visible.length > 0 ? (
				<Table className="min-w-[62rem]">
					<TableCaption className="sr-only">
						Ticket list with requester, category, status, priority, creation date, and actions.
					</TableCaption>
					<TableHeader className="bg-muted/40">
						<TableRow className="hover:bg-transparent">
							<TableHead className="h-11 px-4">Ticket</TableHead>
							<TableHead className="h-11 px-4">Requester</TableHead>
							<TableHead className="h-11 px-4">Category</TableHead>
							<TableHead className="h-11 px-4">Status</TableHead>
							<TableHead className="h-11 px-4">Priority</TableHead>
							<TableHead className="h-11 px-4">Created</TableHead>
							<TableHead className="h-11 w-14 px-3">
								<span className="sr-only">Actions</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{visible.map(ticket => {
							const ticketLabel = `ticket #${ticket.ticketNumber}, ${ticket.title}`
							return (
								<TableRow key={ticket.id} className="group hover:bg-muted/35">
									<TableCell className="min-w-72 px-4 py-3 whitespace-normal">
										<button
											type="button"
											className="focus-visible:ring-ring/50 block w-full rounded-sm text-left outline-none focus-visible:ring-3"
											onClick={() => onView(ticket)}
										>
											<span className="text-muted-foreground block font-mono text-xs font-medium">
												#{ticket.ticketNumber}
											</span>
											<span className="group-hover:text-primary mt-0.5 block font-medium transition-colors">
												{ticket.title}
											</span>
										</button>
									</TableCell>
									<TableCell className="max-w-52 px-4">
										<span
											className="text-muted-foreground block truncate"
											title={ticket.requesterName ?? undefined}
										>
											{ticket.requesterName || "Ticketing requester"}
										</span>
									</TableCell>
									<TableCell className="max-w-48 px-4">
										<span className="text-muted-foreground block truncate" title={ticket.category}>
											{ticket.category}
										</span>
									</TableCell>
									<TableCell className="px-4">
										<TicketingInlineSelect
											ticketId={ticket.id}
											ticketLabel={ticketLabel}
											field="status"
											value={ticket.status}
										/>
									</TableCell>
									<TableCell className="px-4">
										<TicketingInlineSelect
											ticketId={ticket.id}
											ticketLabel={ticketLabel}
											field="priority"
											value={ticket.priority}
										/>
									</TableCell>
									<TableCell className="text-muted-foreground px-4 font-mono text-xs tabular-nums">
										{formatTicketingDate(ticket.createdAt)}
									</TableCell>
									<TableCell className="w-14 px-3">
										<TicketActions ticket={ticket} onView={onView} onEdit={onEdit} />
									</TableCell>
								</TableRow>
							)
						})}
					</TableBody>
				</Table>
			) : (
				<div className="flex h-56 items-center justify-center px-4 text-center">
					<div className="flex max-w-sm flex-col items-center">
						<div className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-full">
							<HugeiconsIcon icon={InboxIcon} className="size-5" strokeWidth={2} />
						</div>
						<p className="font-medium">No matching tickets</p>
						<p className="text-muted-foreground mt-1 text-sm">
							Try a different search term or filter.
						</p>
					</div>
				</div>
			)}

			{filtered.length > 0 ? (
				<div className="bg-muted/10 flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-muted-foreground text-xs">
						Showing {first}–{last} of {filtered.length} · Page {currentPage} of {pageCount}
					</p>
					{pageCount > 1 ? (
						<div className="flex gap-2">
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={currentPage === 1}
								onClick={() => setPage(currentPage - 1)}
							>
								Previous
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={currentPage === pageCount}
								onClick={() => setPage(currentPage + 1)}
							>
								Next
							</Button>
						</div>
					) : null}
				</div>
			) : null}
		</section>
	)
}
