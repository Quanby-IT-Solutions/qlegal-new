"use client"

import { TicketCategoryMetadata, type Ticket } from "@repo/contracts"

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

function statusTone(status: Ticket["status"]) {
	switch (status) {
		case "received":
			return {
				dot: "bg-violet-500",
				text: "text-violet-700 dark:text-violet-300",
			}
		case "in_progress":
			return {
				dot: "bg-primary",
				text: "text-primary",
			}
		case "resolved":
			return {
				dot: "bg-emerald-500",
				text: "text-emerald-700 dark:text-emerald-300",
			}
		case "closed":
			return {
				dot: "bg-stone-500",
				text: "text-stone-700 dark:text-stone-300",
			}
	}
}

export function ticketRowClass(ticket: Ticket, selectedTicketId: number | null) {
	if (ticket.id === selectedTicketId) {
		return "border-l-primary bg-primary/5 hover:bg-primary/10 border-l-2"
	}
	if (ticket.isUnread) return "bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
	if (ticket.status === "in_progress") {
		return "bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20"
	}
	if (ticket.status === "resolved") {
		return "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
	}
	if (ticket.status === "closed") return "bg-muted/40 hover:bg-muted/60"
	return "hover:bg-muted/50"
}

export function UserTicketTable({
	tickets,
	selectedTicketId,
	onSelectTicket,
}: UserTicketTableProps) {
	return (
		<div className="overflow-hidden rounded-xl border">
			<Table>
				<TableHeader>
					<TableRow className="bg-muted/35 hover:bg-muted/35">
						<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
							Ticket
						</TableHead>
						<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
							Status
						</TableHead>
						<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
							Category
						</TableHead>
						<TableHead className="px-4 text-[0.68rem] tracking-[0.08em] uppercase">
							Updated
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{tickets.map(ticket => {
						const tone = statusTone(ticket.status)
						return (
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
								<TableCell className="max-w-[18rem] px-4 py-3">
									<div className="min-w-0">
										<p className="text-muted-foreground text-[0.68rem] font-medium tracking-wide uppercase">
											{ticket.ticketCode}
										</p>
										<p className="truncate text-sm font-medium">{ticket.subject}</p>
									</div>
								</TableCell>
								<TableCell className="px-4 py-3">
									<div className={cn("flex items-center gap-2 text-sm font-medium", tone.text)}>
										<span className={cn("size-2 rounded-full", tone.dot)} aria-hidden="true" />
										{prettyLabel(ticket.status)}
									</div>
								</TableCell>
								<TableCell className="px-4 py-3 text-sm">
									{TicketCategoryMetadata[ticket.category].label}
								</TableCell>
								<TableCell className="text-muted-foreground px-4 py-3 text-sm">
									{formatDate(ticket.updatedAt)}
								</TableCell>
							</TableRow>
						)
					})}
				</TableBody>
			</Table>
		</div>
	)
}
