"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	ArrowLeft01Icon,
	BubbleChatIcon,
	Clock01Icon,
	FileEditIcon,
	Message01FreeIcons,
	Sent02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { TicketCategoryMetadata, type AdminTicket } from "@repo/contracts"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Separator } from "@/core/components/ui/separator"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn, getInitials } from "@/core/lib/utils"
import {
	useAdminTicketAuditsQuery,
	useAdminTicketQuery,
	useMarkAdminTicketViewedMutation,
	useUpdateAdminTicketStatusMutation,
} from "@/features/admin/api/admin.hooks"
import {
	useOpenDmConversationMutation,
	useResolveDmPeerByEmailMutation,
} from "@/features/messages/api/messages.hooks"

type TicketStatus = AdminTicket["status"]
type TicketTimelineItem =
	| {
			type: "submitted"
			label: string
			occurredAt: string
	  }
	| {
			type: "status"
			label: string
			occurredAt: string
			from: TicketStatus | null
			to: TicketStatus
	  }
	| {
			type: "viewed"
			label: string
			occurredAt: string
			actorUserId: string | null
	  }

const STATUS_OPTIONS: TicketStatus[] = ["received", "in_progress", "resolved", "closed"]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ").replace(/^\w/, char => char.toUpperCase())
}

function statusClasses(status: TicketStatus): string {
	switch (status) {
		case "received":
			return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200"
		case "in_progress":
			return "border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-900/60 dark:bg-pink-950/40 dark:text-pink-200"
		case "resolved":
			return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
		case "closed":
			return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-200"
		default:
			return "border-border bg-background"
	}
}

function priorityClasses(priority: AdminTicket["priority"]): string {
	switch (priority) {
		case "urgent":
			return "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-200"
		case "high":
			return "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
		case "medium":
			return "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
		case "low":
			return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
		default:
			return "bg-muted text-muted-foreground"
	}
}

function formatDateTime(value: string) {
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

function buildTicketMessage(ticket: AdminTicket) {
	return `Hi! Thank you for contacting our support team. We’ve received your ticket regarding “${ticket.subject}”.`
}

function getAuditStatus(value: unknown): TicketStatus | null {
	if (
		value === "received" ||
		value === "in_progress" ||
		value === "resolved" ||
		value === "closed"
	) {
		return value
	}
	return null
}

export function buildAdminTicketTimeline(
	ticket: AdminTicket,
	audits: {
		eventType?: string
		occurredAt: string
		actorUserId?: string | null
		payload?: unknown
	}[]
) {
	const items: TicketTimelineItem[] = [
		{
			type: "submitted",
			label: "Ticket submitted",
			occurredAt: ticket.createdAt,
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

	for (const audit of audits) {
		if (audit.eventType === "admin_ticket_viewed") {
			items.push({
				type: "viewed",
				label: "Viewed by support",
				occurredAt: audit.occurredAt,
				actorUserId: audit.actorUserId ?? null,
			})
			continue
		}

		const payload =
			audit.payload && typeof audit.payload === "object"
				? (audit.payload as Record<string, unknown>)
				: null
		const to = getAuditStatus(payload?.to)
		if (!to) continue

		items.push({
			type: "status",
			label: `Status set to ${prettyLabel(to)}`,
			occurredAt: audit.occurredAt,
			from: getAuditStatus(payload?.from),
			to,
		})
	}

	const seenViewedTimestamps = new Set<string>()
	const deduplicated = items.filter(item => {
		if (item.type !== "viewed") return true
		if (seenViewedTimestamps.has(item.occurredAt)) return false
		seenViewedTimestamps.add(item.occurredAt)
		return true
	})

	return deduplicated.sort(
		(a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
	)
}

interface AdminTicketDetailContentProps {
	ticketId: number
}

export function AdminTicketDetailContent({ ticketId }: AdminTicketDetailContentProps) {
	const router = useRouter()
	const ticketQ = useAdminTicketQuery(ticketId)
	const ticketAuditsQ = useAdminTicketAuditsQuery(ticketId)
	const updateStatus = useUpdateAdminTicketStatusMutation()
	const markViewed = useMarkAdminTicketViewedMutation()
	const { isPending: isMarkingViewed, mutateAsync: markViewedAsync } = markViewed
	const openConversation = useOpenDmConversationMutation()
	const resolvePeerByEmail = useResolveDmPeerByEmailMutation()
	const [nextStatus, setNextStatus] = React.useState<TicketStatus | null>(null)
	const attemptedViewedTicketId = React.useRef<number | null>(null)

	React.useEffect(() => {
		if (ticketQ.data) {
			setNextStatus(ticketQ.data.status)
		}
	}, [ticketQ.data])

	React.useEffect(() => {
		const ticket = ticketQ.data
		if (!ticket?.isUnread || isMarkingViewed || attemptedViewedTicketId.current === ticket.id) {
			return
		}
		attemptedViewedTicketId.current = ticket.id
		void markViewedAsync({ id: ticket.id })
	}, [ticketQ.data, isMarkingViewed, markViewedAsync])

	React.useEffect(() => {
		if (ticketQ.data?.id !== attemptedViewedTicketId.current) {
			attemptedViewedTicketId.current = null
		}
	}, [ticketQ.data?.id])

	async function onUpdateStatus() {
		if (!nextStatus) return
		await updateStatus.mutateAsync({ id: ticketId, status: nextStatus })
	}

	async function onMessageUser(ticket: AdminTicket) {
		try {
			let peerUserId = ticket.authorId
			if (!peerUserId) {
				const peer = await resolvePeerByEmail.mutateAsync(ticket.email)
				peerUserId = peer?.id ?? null
			}

			if (!peerUserId) {
				toast.error("No user account was found for this ticket email.")
				return
			}

			const conversation = await openConversation.mutateAsync(peerUserId)
			const params = new URLSearchParams({
				conversation: conversation.id,
				draft: buildTicketMessage(ticket),
			})
			params.set("statusTicketId", String(ticket.id))
			params.set("ticketStatus", ticket.status)
			if (ticket.authorId) {
				params.set("ticketId", String(ticket.id))
			}
			router.push(`/admin/messages?${params.toString()}` as Route)
		} catch (error) {
			const message =
				error instanceof Error && error.message.trim()
					? error.message
					: "Could not open the user's conversation."
			toast.error(message)
		}
	}

	if (ticketQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (ticketQ.isError || !ticketQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{ticketQ.error instanceof Error ? ticketQ.error.message : "Ticket not found."}
			</p>
		)
	}

	const ticket = ticketQ.data
	const statusChanged = nextStatus !== null && nextStatus !== ticket.status
	const submitted = formatDateTime(ticket.createdAt)
	const isOpeningMessage = openConversation.isPending || resolvePeerByEmail.isPending
	const timeline = buildAdminTicketTimeline(ticket, ticketAuditsQ.data ?? [])

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Link
					href={"/admin/tickets" as Route}
					className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm font-medium"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
					Back to tickets
				</Link>
				<Badge
					variant="outline"
					className={cn("gap-2 rounded-md px-3 py-2 font-medium", statusClasses(ticket.status))}
				>
					<span className="size-2 rounded-full bg-current" />
					{prettyLabel(ticket.status)}
				</Badge>
			</div>

			<div>
				<h1 className="text-3xl font-semibold tracking-normal">Ticket {ticket.ticketCode}</h1>
				<p className="text-muted-foreground mt-1 text-sm">
					Review ticket details and update status.
				</p>
			</div>

			<Card className="shadow-sm">
				<CardContent className="p-6">
					<div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-center">
						<div className="flex min-w-0 items-center gap-5">
							<Avatar className="size-14">
								<AvatarFallback className="bg-violet-100 text-base font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-200">
									{getInitials(ticket.name)}
								</AvatarFallback>
							</Avatar>
							<div className="min-w-0">
								<h2 className="truncate text-lg font-semibold">{ticket.subject}</h2>
								<p className="text-muted-foreground mt-1 truncate text-sm">
									{ticket.name} <span className="px-1">•</span> {ticket.email}
								</p>
							</div>
						</div>
						<div className="grid grid-cols-2 gap-6">
							<div>
								<p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
									Priority
								</p>
								<Badge
									className={cn("mt-2 rounded-md px-2.5 py-1", priorityClasses(ticket.priority))}
								>
									{prettyLabel(ticket.priority)}
								</Badge>
							</div>
							<div>
								<p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
									Category
								</p>
								<p className="mt-2 text-sm font-medium">
									{TicketCategoryMetadata[ticket.category].label}
								</p>
							</div>
							<div>
								<p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
									Submitted
								</p>
								<p className="mt-2 text-sm font-medium">{submitted.date}</p>
								<p className="text-muted-foreground text-xs">{submitted.time}</p>
							</div>
						</div>
					</div>
				</CardContent>
			</Card>

			<div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
				<Card className="shadow-sm">
					<CardContent className="space-y-7 p-6">
						<section className="space-y-4">
							<div className="flex items-center gap-3">
								<IconBadge icon={BubbleChatIcon} />
								<h2 className="font-semibold">Concern</h2>
							</div>
							<p className="text-muted-foreground text-sm leading-7 whitespace-pre-wrap">
								{ticket.concern}
							</p>
						</section>

						<Separator />

						<section className="space-y-4">
							<div className="flex items-center gap-3">
								<IconBadge icon={Clock01Icon} />
								<h2 className="font-semibold">Activity Timeline</h2>
							</div>
							<div className="relative ml-4 space-y-6 pl-8">
								<span className="bg-border absolute top-3 bottom-3 left-0 w-px" />
								{timeline.map(item => {
									const occurred = formatDateTime(item.occurredAt)
									return (
										<div key={`${item.type}-${item.occurredAt}`} className="relative">
											<span className="absolute top-1.5 -left-[2.375rem] size-3 rounded-full bg-violet-700 ring-4 ring-violet-100 dark:ring-violet-950" />
											<p className="text-sm font-medium">{item.label}</p>
											{item.type === "status" && item.from ? (
												<p className="text-muted-foreground mt-1 text-xs">
													{prettyLabel(item.from)} to {prettyLabel(item.to)}
												</p>
											) : null}
											<p className="text-muted-foreground mt-2 text-xs">
												{occurred.date} <span className="px-1">•</span> {occurred.time}
											</p>
										</div>
									)
								})}
								{ticketAuditsQ.isError ? (
									<p className="text-destructive text-xs" role="alert">
										Could not load status history.
									</p>
								) : null}
							</div>
						</section>
					</CardContent>
				</Card>

				<div className="space-y-6">
					<Card className="shadow-sm">
						<CardHeader className="pb-3">
							<CardTitle className="flex items-center gap-3 text-base">
								<IconBadge icon={FileEditIcon} />
								Ticket Status
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4">
							<Select
								value={nextStatus ?? ticket.status}
								onValueChange={value => setNextStatus(value as TicketStatus)}
							>
								<SelectTrigger className="h-12 w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{STATUS_OPTIONS.map(option => (
										<SelectItem
											key={option}
											value={option}
											className="hover:bg-violet-700 hover:text-white focus:bg-violet-700! focus:text-white! data-highlighted:bg-violet-700! data-highlighted:text-white!"
										>
											{prettyLabel(option)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Button
								type="button"
								disabled={!statusChanged || updateStatus.isPending}
								onClick={() => void onUpdateStatus()}
								className="h-12 w-full bg-violet-700 text-white hover:bg-violet-800"
							>
								{updateStatus.isPending ? "Updating..." : "Update status"}
							</Button>
							{updateStatus.isError ? (
								<p className="text-destructive text-sm" role="alert">
									{updateStatus.error instanceof Error
										? updateStatus.error.message
										: "Could not update status."}
								</p>
							) : null}
							{updateStatus.isSuccess && !statusChanged ? (
								<p className="text-sm text-emerald-700">Status updated.</p>
							) : null}
						</CardContent>
					</Card>

					<Card className="shadow-sm">
						<CardHeader className="pb-3">
							<CardTitle className="flex items-center gap-3 text-base">
								<IconBadge icon={Message01FreeIcons} />
								Actions
							</CardTitle>
						</CardHeader>
						<CardContent>
							<Button
								type="button"
								disabled={isOpeningMessage}
								onClick={() => void onMessageUser(ticket)}
								className="h-11 w-full bg-violet-700 px-6 text-white hover:bg-violet-800"
							>
								<HugeiconsIcon icon={Sent02Icon} className="size-4" strokeWidth={2} />
								{isOpeningMessage ? "Opening..." : "Message user"}
							</Button>
						</CardContent>
					</Card>
				</div>
			</div>
		</div>
	)
}

function IconBadge({ icon, className }: { icon: typeof BubbleChatIcon; className?: string }) {
	return (
		<span
			className={cn(
				"flex size-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-200",
				className
			)}
		>
			<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
		</span>
	)
}
