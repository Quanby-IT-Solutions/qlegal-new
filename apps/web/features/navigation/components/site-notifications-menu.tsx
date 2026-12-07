"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	CloudUploadIcon,
	Invoice01Icon,
	Message01Icon,
	MoneyReceive01Icon,
	Notification03FreeIcons,
	SignatureIcon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { isToday } from "date-fns"

import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { useMarkConversationReadMutation } from "@/features/messages/api/messages.hooks"
import {
	useMarkAllNotificationsReadMutation,
	useMarkNotificationReadMutation,
	useNotificationReadStateQuery,
} from "@/features/navigation/api/notification-read-state.hooks"
import {
	useSiteNotifications,
	type SiteNotificationItem,
	type SiteNotificationKind,
} from "@/features/navigation/api/use-site-notifications"
import {
	EMPTY_READ_STATE,
	isNotificationUnread,
} from "@/features/navigation/lib/notification-read-state"

type Filter = "all" | SiteNotificationKind

const FILTERS: { key: Filter; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "quote", label: "Quotes" },
	{ key: "payment", label: "Payments" },
	{ key: "upload", label: "Uploads" },
	{ key: "invite", label: "Invites" },
	{ key: "message", label: "Messages" },
	{ key: "request", label: "Requests" },
]

export const KIND_STYLES: Record<SiteNotificationKind, { icon: typeof Message01Icon; tile: string }> = {
	quote: {
		icon: Invoice01Icon,
		tile: "bg-[#E8F4FA] text-[#0B6E99] dark:bg-[#7EC8E8]/16 dark:text-[#7EC8E8]",
	},
	payment: {
		icon: MoneyReceive01Icon,
		tile: "bg-[#E8F6EC] text-[#1E7B34] dark:bg-[#7FD4A0]/16 dark:text-[#7FD4A0]",
	},
	upload: {
		icon: CloudUploadIcon,
		tile: "bg-[#F8F0E0] text-[#8A5A00] dark:bg-[#E2B657]/16 dark:text-[#E2B657]",
	},
	invite: {
		icon: SignatureIcon,
		tile: "bg-[#F3EFFB] text-[#5A3A9E] dark:bg-[#B9A5F0]/16 dark:text-[#B9A5F0]",
	},
	request: {
		icon: SignatureIcon,
		tile: "bg-[#E6F4F1] text-[#0F6B5C] dark:bg-[#7FD4C4]/16 dark:text-[#7FD4C4]",
	},
	message: {
		icon: Message01Icon,
		tile: "bg-[#EDF3FE] text-[#1F4FB8] dark:bg-[#8FB4F5]/16 dark:text-[#8FB4F5]",
	},
}

export const notificationUnreadRowClassName = "bg-[#EDF3FE] dark:bg-[#182D5E]"

function NotificationRow({
	item,
	unread,
	onOpen,
}: {
	item: SiteNotificationItem
	unread: boolean
	onOpen: (item: SiteNotificationItem) => void
}) {
	const style = KIND_STYLES[item.kind]
	const needsAction = item.urgency === "critical"

	return (
		<Link
			href={item.href as Route}
			onClick={() => onOpen(item)}
			className={cn(
				"hover:bg-muted focus-visible:bg-muted focus-visible:ring-ring/50 group relative flex items-start gap-3 rounded-xl p-3 transition-colors outline-none focus-visible:ring-[3px]",
				unread && notificationUnreadRowClassName
			)}
		>
			{unread ? (
				<span
					className="bg-primary absolute top-1/2 left-1 size-1.5 -translate-y-1/2 rounded-full"
					aria-label="Unread"
				/>
			) : null}
			<span
				className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", style.tile)}
				aria-hidden
			>
				<HugeiconsIcon icon={style.icon} className="size-[18px]" strokeWidth={1.8} />
			</span>
			<span className="min-w-0 flex-1">
				<span className="flex items-baseline justify-between gap-2">
					<span className={cn("truncate text-sm", unread ? "font-semibold" : "font-medium")}>
						{item.title}
					</span>
					<span className="text-muted-foreground shrink-0 text-[0.6875rem] tabular-nums">
						{item.time}
					</span>
				</span>
				{item.body ? (
					<span className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-relaxed break-words">
						{item.body}
					</span>
				) : null}
				{needsAction ? (
					<span className="text-destructive mt-1 inline-flex items-center gap-1 text-[0.6875rem] font-medium">
						<span className="bg-destructive size-1.5 rounded-full" aria-hidden />
						Needs your action
					</span>
				) : null}
			</span>
		</Link>
	)
}

function NotificationGroup({
	label,
	items,
	isUnread,
	onOpen,
}: {
	label: string
	items: SiteNotificationItem[]
	isUnread: (item: SiteNotificationItem) => boolean
	onOpen: (item: SiteNotificationItem) => void
}) {
	if (items.length === 0) return null
	return (
		<section aria-label={label} className="space-y-0.5">
			<h3 className="text-muted-foreground px-3 pt-2 pb-1 text-[0.6875rem] font-semibold tracking-wide uppercase">
				{label}
			</h3>
			{items.map(item => (
				<NotificationRow key={item.id} item={item} unread={isUnread(item)} onOpen={onOpen} />
			))}
		</section>
	)
}

/**
 * The bell: what happened, grouped by when, filterable by kind.
 *
 * Every row is a short headline and the who-and-what under it, with an icon for its kind,
 * so a payment reads apart from an upload at a glance rather than as one more sentence.
 */
export function SiteNotificationsMenu({ triggerClassName }: { triggerClassName?: string }) {
	const { notifications, userId, isLoading } = useSiteNotifications()
	const markRead = useMarkConversationReadMutation()

	// What this person has seen, kept on the server so it follows them across devices. The
	// items are live data (an upload stays "to claim" until claimed), so "read" is their mark.
	const readStateQ = useNotificationReadStateQuery(Boolean(userId))
	const readState = readStateQ.data ?? EMPTY_READ_STATE
	const markOneRead = useMarkNotificationReadMutation()
	const markAllRead = useMarkAllNotificationsReadMutation()

	const isUnread = (item: SiteNotificationItem) => isNotificationUnread(item, readState)
	const unreadCount = notifications.filter(isUnread).length
	const [filter, setFilter] = React.useState<Filter>("all")
	const listRef = React.useRef<HTMLDivElement>(null)

	const counts = React.useMemo(() => {
		const next: Record<Filter, number> = {
			all: notifications.length,
			quote: 0,
			payment: 0,
			upload: 0,
			invite: 0,
			message: 0,
			request: 0,
		}
		for (const item of notifications) next[item.kind]++
		return next
	}, [notifications])

	const visible = filter === "all" ? notifications : notifications.filter(n => n.kind === filter)
	const today = visible.filter(n => n.sortAt > 0 && isToday(n.sortAt))
	const earlier = visible.filter(n => !(n.sortAt > 0 && isToday(n.sortAt)))
	const messageItems = notifications.filter(n => n.kind === "message")

	function conversationIdOf(item: SiteNotificationItem) {
		return item.id.replace(/^message-/, "")
	}

	function handleOpen(item: SiteNotificationItem) {
		if (isUnread(item)) {
			markOneRead.mutate({ id: item.id, currentIds: notifications.map(n => n.id) })
		}
		if (item.kind !== "message") return
		const conversationId = conversationIdOf(item)
		if (conversationId) markRead.mutate(conversationId)
	}

	function handleMarkAllRead() {
		markAllRead.mutate()
		for (const item of messageItems) {
			const conversationId = conversationIdOf(item)
			if (conversationId) void markRead.mutateAsync(conversationId)
		}
	}

	return (
		<Popover>
			<PopoverTrigger
				className={cn(
					"ring-ring hover:bg-muted text-foreground relative flex size-9 items-center justify-center rounded-md outline-hidden transition-colors",
					"focus-visible:ring-2",
					triggerClassName
				)}
				aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
			>
				<HugeiconsIcon icon={Notification03FreeIcons} className="size-4" strokeWidth={2} />
				{unreadCount > 0 ? (
					<span className="bg-primary text-primary-foreground ring-background absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.5625rem] font-semibold tabular-nums ring-2">
						{unreadCount > 9 ? "9+" : unreadCount}
					</span>
				) : null}
			</PopoverTrigger>
			<PopoverContent
				side="bottom"
				align="end"
				initialFocus={listRef}
				className="w-[min(24rem,calc(100vw-2rem))] gap-0 overflow-hidden p-0"
			>
				<header className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
					<div className="flex items-center gap-2">
						<h2 className="text-sm font-semibold">Notifications</h2>
						{unreadCount > 0 ? (
							<span className="bg-primary/10 text-primary rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums">
								{unreadCount} new
							</span>
						) : null}
					</div>
					{unreadCount > 0 ? (
						<button
							type="button"
							className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium outline-none focus-visible:ring-[3px] disabled:opacity-50"
							disabled={markRead.isPending}
							onClick={handleMarkAllRead}
						>
							<HugeiconsIcon icon={Tick02Icon} className="size-3.5" aria-hidden />
							Mark all as read
						</button>
					) : null}
				</header>

				{notifications.length > 0 ? (
					<div
						role="tablist"
						aria-label="Filter notifications"
						className="flex gap-1 border-b px-3 pb-2"
					>
						{FILTERS.filter(f => f.key === "all" || counts[f.key] > 0).map(f => {
							const selected = filter === f.key
							return (
								<button
									key={f.key}
									type="button"
									role="tab"
									aria-selected={selected}
									onClick={() => setFilter(f.key)}
									className={cn(
										"focus-visible:ring-ring/50 inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]",
										selected
											? "bg-primary text-primary-foreground"
											: "text-muted-foreground hover:bg-muted hover:text-foreground"
									)}
								>
									{f.label}
									<span className={cn("tabular-nums", selected ? "opacity-80" : "opacity-60")}>
										{counts[f.key]}
									</span>
								</button>
							)
						})}
					</div>
				) : null}

				<div
					ref={listRef}
					tabIndex={-1}
					className="max-h-[min(28rem,70vh)] overflow-x-hidden overflow-y-auto overscroll-contain p-1.5 outline-none [scrollbar-width:thin]"
				>
					{isLoading ? (
						<div className="space-y-2 p-2" aria-busy>
							{[0, 1, 2].map(i => (
								<div key={i} className="flex gap-3 p-1">
									<div className="bg-muted size-9 animate-pulse rounded-lg" />
									<div className="flex-1 space-y-2 py-1">
										<div className="bg-muted h-3 w-2/3 animate-pulse rounded" />
										<div className="bg-muted h-3 w-full animate-pulse rounded" />
									</div>
								</div>
							))}
						</div>
					) : visible.length === 0 ? (
						<div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
							<span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full">
								<HugeiconsIcon icon={Notification03FreeIcons} className="size-5" />
							</span>
							<p className="text-sm font-medium">You&apos;re all caught up</p>
							<p className="text-muted-foreground text-xs">
								Quotes, payments, uploads, signer invites and messages will show up here.
							</p>
						</div>
					) : (
						<>
							<NotificationGroup
								label="Today"
								items={today}
								isUnread={isUnread}
								onOpen={handleOpen}
							/>
							<NotificationGroup
								label="Earlier"
								items={earlier}
								isUnread={isUnread}
								onOpen={handleOpen}
							/>
						</>
					)}
				</div>
			</PopoverContent>
		</Popover>
	)
}
