"use client"

import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Copy01Icon, Sent02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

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

function statusClasses(status: Ticket["status"]): string {
	switch (status) {
		case "received":
			return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200"
		case "in_progress":
			return "border-primary/30 bg-primary/10 text-primary"
		case "resolved":
			return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
		case "closed":
			return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-200"
		default:
			return "border-border bg-background"
	}
}

function MetaBox({ label, value }: { label: string; value: string }) {
	return (
		<div className="bg-muted/40 rounded-xl border px-3 py-3">
			<p className="text-muted-foreground text-[0.65rem] font-semibold tracking-[0.08em] uppercase">
				{label}
			</p>
			<p className="mt-1.5 text-sm font-medium break-words">{value}</p>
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

async function copyTicketLink(ticketId: number) {
	const url = `${window.location.origin}/submit-ticket?ticketId=${ticketId}`
	await navigator.clipboard.writeText(url)
	toast.success("Link copied")
}

export function UserTicketDetail({ ticketId }: UserTicketDetailProps) {
	const router = useRouter()
	const ticketQ = useMyTicketQuery(ticketId)

	if (ticketId === null) {
		return (
			<aside className="bg-card text-card-foreground rounded-xl border p-5">
				<p className="text-muted-foreground text-sm">Select a ticket to view details.</p>
			</aside>
		)
	}

	if (ticketQ.isPending) {
		return (
			<aside className="bg-card rounded-xl border p-5">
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
			<aside className="bg-card rounded-xl border p-5">
				<p className="text-destructive text-sm" role="alert">
					{ticketQ.error instanceof Error ? ticketQ.error.message : "Ticket not found."}
				</p>
			</aside>
		)
	}

	const ticket = ticketQ.data
	const timeline = buildUserTicketTimeline(ticket)
	const submitted = formatDateTime(ticket.createdAt)
	const canReply = Boolean(ticket.hasSupportMessage && ticket.supportConversationId)

	return (
		<aside className="bg-card text-card-foreground flex h-full min-h-[28rem] flex-col rounded-xl border">
			<div className="flex-1 space-y-5 p-5">
				<div className="space-y-3">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div className="min-w-0 space-y-2">
							<div className="flex flex-wrap items-center gap-2">
								<h2 className="text-lg font-semibold tracking-normal">{ticket.ticketCode}</h2>
								<Badge
									variant="outline"
									className={cn("gap-1.5 rounded-full px-2.5 py-1", statusClasses(ticket.status))}
								>
									<span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
									{prettyLabel(ticket.status)}
								</Badge>
							</div>
							<p className="text-muted-foreground text-sm break-words">{ticket.subject}</p>
						</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="shrink-0 gap-1.5"
							onClick={() => void copyTicketLink(ticket.id)}
						>
							<HugeiconsIcon icon={Copy01Icon} className="size-3.5" strokeWidth={2} />
							Copy link
						</Button>
					</div>

					<p className="text-muted-foreground text-sm">
						<span className="text-foreground font-medium">{ticket.name}</span>
						<span className="px-1.5">·</span>
						{TicketCategoryMetadata[ticket.category].label}
						<span className="px-1.5">·</span>
						{submitted.date}
					</p>
				</div>

				<div className="grid grid-cols-2 gap-2.5">
					<MetaBox label="Priority" value={prettyLabel(ticket.priority)} />
					<MetaBox label="Read state" value={ticket.isUnread ? "Unread" : "Viewed"} />
					<MetaBox label="Category" value={TicketCategoryMetadata[ticket.category].label} />
					<MetaBox label="Status" value={prettyLabel(ticket.status)} />
				</div>

				<section className="space-y-2">
					<h3 className="text-muted-foreground text-[0.68rem] font-semibold tracking-[0.08em] uppercase">
						Full concern text
					</h3>
					<p className="text-sm leading-6 break-words whitespace-pre-wrap">{ticket.concern}</p>
				</section>

				<section className="space-y-3">
					<h3 className="text-muted-foreground text-[0.68rem] font-semibold tracking-[0.08em] uppercase">
						Timeline
					</h3>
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
												"bg-primary mt-1.5 size-2 rounded-full",
												index < timeline.length - 1 &&
													"after:bg-border relative after:absolute after:top-2 after:left-1/2 after:h-10 after:w-px after:-translate-x-1/2"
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

			{canReply ? (
				<div className="border-t p-4">
					<Button
						type="button"
						className="h-11 w-full gap-2"
						onClick={() =>
							router.push(`/messages?conversation=${ticket.supportConversationId}` as Route)
						}
					>
						<HugeiconsIcon icon={Sent02Icon} className="size-4" strokeWidth={2} />
						Reply
					</Button>
				</div>
			) : null}
		</aside>
	)
}
