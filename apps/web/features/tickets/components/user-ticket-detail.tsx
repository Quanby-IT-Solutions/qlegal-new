"use client"

import type { Route } from "next"
import { useRouter } from "next/navigation"

import { TicketCategoryMetadata, type Ticket, type TicketTimelineItem } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useMyTicketQuery } from "@/features/tickets/api/tickets.hooks"

interface UserTicketDetailProps {
	ticketId: number | null
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ").replace(/^\w/, char => char.toUpperCase())
}

function toIsoString(value: Date | string): string {
	return value instanceof Date ? value.toISOString() : value
}

function formatDateTime(value: Date | string) {
	const date = new Date(value)
	return {
		date: date.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
			year: "numeric",
		}),
		time: date.toLocaleTimeString(undefined, {
			hour: "numeric",
			minute: "2-digit",
		}),
	}
}

function DetailItem({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<p className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
				{label}
			</p>
			<p className="mt-1 break-words text-sm font-medium">{value}</p>
		</div>
	)
}

export function buildUserTicketTimeline(ticket: Ticket): UserTicketTimelineItem[] {
	const items = ticket.timeline.length ? ticket.timeline : buildFallbackTimeline(ticket)

	return [...items].sort((a, b) => {
		const diff = new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
		if (diff !== 0) return diff
		return timelineTypeRank(a.type) - timelineTypeRank(b.type)
	})
}

type UserTicketTimelineItem = TicketTimelineItem

function timelineTypeRank(type: TicketTimelineItem["type"]): number {
	if (type === "status") return 0
	if (type === "viewed") return 1
	return 2
}

function buildFallbackTimeline(ticket: Ticket): TicketTimelineItem[] {
	const items: TicketTimelineItem[] = [
		{
			type: "submitted",
			label: "Ticket submitted",
			occurredAt: toIsoString(ticket.createdAt),
		},
	]

	if (ticket.firstViewedAt) {
		items.push({
			type: "viewed",
			label: "Viewed by support",
			occurredAt: ticket.firstViewedAt,
			actorUserId: ticket.firstViewedByUserId,
		})
	}

	items.push({
		type: "status",
		label: `Status: ${prettyLabel(ticket.status)}`,
		occurredAt: toIsoString(ticket.updatedAt),
		from: null,
		to: ticket.status,
	})

	return items
}

export function UserTicketDetail({ ticketId }: UserTicketDetailProps) {
	const router = useRouter()
	const ticketQ = useMyTicketQuery(ticketId)

	if (ticketId === null) {
		return (
			<aside className="border-border bg-card text-card-foreground rounded-lg border p-4">
				<p className="text-muted-foreground text-sm">Select a ticket to view details.</p>
			</aside>
		)
	}

	if (ticketQ.isPending) {
		return (
			<aside className="border-border bg-card rounded-lg border p-4">
				<div className="space-y-4">
					<Skeleton className="h-6 w-32" />
					<Skeleton className="h-20 w-full" />
					<Skeleton className="h-32 w-full" />
				</div>
			</aside>
		)
	}

	if (ticketQ.isError || !ticketQ.data) {
		return (
			<aside className="border-border bg-card rounded-lg border p-4">
				<p className="text-destructive text-sm" role="alert">
					{ticketQ.error instanceof Error ? ticketQ.error.message : "Ticket not found."}
				</p>
			</aside>
		)
	}

	const ticket = ticketQ.data
	const timeline = buildUserTicketTimeline(ticket)
	const submitted = formatDateTime(ticket.createdAt)
	const viewed = ticket.firstViewedAt ? formatDateTime(ticket.firstViewedAt) : null
	const supportConversationId =
		ticket.hasSupportMessage && ticket.supportConversationId ? ticket.supportConversationId : null

	return (
		<aside className="border-border bg-card text-card-foreground rounded-lg border p-4">
			<div className="space-y-6">
				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-base font-semibold">Ticket {ticket.ticketCode}</h2>
						<Badge variant={ticket.isUnread ? "outline" : "secondary"}>
							{ticket.isUnread ? "Unread" : "Viewed"}
						</Badge>
					</div>
					<p className="text-muted-foreground break-words text-sm">{ticket.subject}</p>
					{supportConversationId ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() =>
								router.push(`/messages?conversation=${supportConversationId}` as Route)
							}
						>
							Message support
						</Button>
					) : null}
				</div>

				<div className="grid grid-cols-2 gap-4">
					<DetailItem label="Ticket code" value={ticket.ticketCode} />
					<DetailItem label="Category" value={TicketCategoryMetadata[ticket.category].label} />
					<DetailItem label="Priority" value={prettyLabel(ticket.priority)} />
					<DetailItem label="Status" value={prettyLabel(ticket.status)} />
					<DetailItem label="Submitted date" value={`${submitted.date}, ${submitted.time}`} />
					<div className="col-span-2">
						<DetailItem
							label="Viewed date"
							value={viewed ? `${viewed.date}, ${viewed.time}` : "Not viewed yet"}
						/>
					</div>
				</div>

				<section className="space-y-2">
					<h3 className="text-sm font-semibold">Full concern text</h3>
					<p className="text-muted-foreground whitespace-pre-wrap break-words text-sm leading-6">
						{ticket.concern}
					</p>
				</section>

				<section className="space-y-3">
					<h3 className="text-sm font-semibold">Timeline</h3>
					<div className="space-y-3">
						{timeline.map((item, index) => {
							const occurred = formatDateTime(item.occurredAt)
							return (
								<div
									key={`${item.label}-${item.occurredAt}`}
									className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3"
								>
									<div className="flex justify-center">
										<span
											className={cn(
												"bg-foreground mt-1 size-2 rounded-full",
												index < timeline.length - 1 &&
													"after:bg-border relative after:absolute after:left-1/2 after:top-2 after:h-10 after:w-px after:-translate-x-1/2"
											)}
										/>
									</div>
									<div>
										<p className="text-sm font-medium">{item.label}</p>
										<p className="text-muted-foreground text-xs">
											{occurred.date}, {occurred.time}
										</p>
									</div>
								</div>
							)
						})}
					</div>
				</section>
			</div>
		</aside>
	)
}
