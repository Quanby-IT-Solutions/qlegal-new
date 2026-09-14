"use client"

import { TicketCategoryMetadata, type Ticket } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"

interface UserTicketTableProps {
	tickets: Ticket[]
	selectedTicketId: number | null
	onSelectTicket: (ticketId: number) => void
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ").replace(/^\w/, char => char.toUpperCase())
}

function formatDate(value: Date | string): string {
	return new Date(value).toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
}

export function ticketRowClass(ticket: Ticket, selectedTicketId: number | null) {
	if (ticket.id === selectedTicketId) return "bg-muted"
	if (ticket.isUnread) return "bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
	if (ticket.status === "in_progress")
		return "bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20"
	if (ticket.status === "resolved")
		return "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
	if (ticket.status === "closed") return "bg-muted/40 hover:bg-muted/60"
	return "hover:bg-muted/50"
}

function statusBadgeVariant(
	status: Ticket["status"]
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "received":
			return "outline"
		case "in_progress":
			return "secondary"
		case "resolved":
			return "default"
		case "closed":
			return "destructive"
		default:
			return "outline"
	}
}

export function UserTicketTable({
	tickets,
	selectedTicketId,
	onSelectTicket,
}: UserTicketTableProps) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Ticket code</TableHead>
					<TableHead>Category</TableHead>
					<TableHead>Subject</TableHead>
					<TableHead>Submitted date</TableHead>
					<TableHead>Priority</TableHead>
					<TableHead>Status</TableHead>
					<TableHead>Read state</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{tickets.map(ticket => (
					<TableRow
						key={ticket.id}
						tabIndex={0}
						aria-selected={ticket.id === selectedTicketId}
						className={cn("cursor-pointer", ticketRowClass(ticket, selectedTicketId))}
						onClick={() => onSelectTicket(ticket.id)}
						onKeyDown={event => {
							if (event.key === "Enter" || event.key === " ") {
								event.preventDefault()
								onSelectTicket(ticket.id)
							}
						}}
					>
						<TableCell className="font-medium">{ticket.ticketCode}</TableCell>
						<TableCell>
							<Badge variant="outline">{TicketCategoryMetadata[ticket.category].label}</Badge>
						</TableCell>
						<TableCell className="max-w-[18rem]">
							<p className="truncate">{ticket.subject}</p>
						</TableCell>
						<TableCell>{formatDate(ticket.createdAt)}</TableCell>
						<TableCell>
							<Badge variant="secondary">{prettyLabel(ticket.priority)}</Badge>
						</TableCell>
						<TableCell>
							<Badge variant={statusBadgeVariant(ticket.status)}>
								{prettyLabel(ticket.status)}
							</Badge>
						</TableCell>
						<TableCell>
							<Badge variant={ticket.isUnread ? "outline" : "secondary"}>
								{ticket.isUnread ? "Unread" : "Viewed"}
							</Badge>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}
