"use client"

import type { Route } from "next"
import Link from "next/link"
import { Notification03FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { useMarkConversationReadMutation } from "@/features/messages/api/messages.hooks"
import {
	useSiteNotifications,
	type SiteNotificationItem,
	type SiteNotificationUrgency,
} from "@/features/navigation/api/use-site-notifications"

function urgencyDotClass(urgency: SiteNotificationUrgency) {
	switch (urgency) {
		case "critical":
			return "bg-destructive"
		case "accent":
			return "bg-accent"
		default:
			return "bg-cyan-500"
	}
}

function NotificationRow({
	item,
	markRead,
}: {
	item: SiteNotificationItem
	markRead: ReturnType<typeof useMarkConversationReadMutation>
}) {
	function handleClick() {
		if (!item.id.startsWith("message-")) return
		const conversationId = item.id.replace(/^message-/, "")
		if (conversationId) {
			markRead.mutate(conversationId)
		}
	}

	return (
		<Link
			href={item.href as Route}
			onClick={handleClick}
			className="hover:bg-muted flex items-start gap-2.5 rounded-lg p-2.5 transition-colors"
		>
			<span className={cn("mt-1.5 size-2 shrink-0 rounded-full", urgencyDotClass(item.urgency))} />
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="text-sm leading-snug font-medium">{item.message}</p>
				<span className="text-muted-foreground text-xs">{item.time}</span>
			</div>
		</Link>
	)
}

export function SiteNotificationsMenu({ triggerClassName }: { triggerClassName?: string }) {
	const { notifications, isLoading } = useSiteNotifications()
	const markRead = useMarkConversationReadMutation()

	const messageNotifications = notifications.filter(item => item.id.startsWith("message-"))
	const canMarkMessagesRead = messageNotifications.length > 0

	function handleMarkMessagesRead() {
		for (const item of messageNotifications) {
			const conversationId = item.id.replace(/^message-/, "")
			if (conversationId) {
				void markRead.mutateAsync(conversationId)
			}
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
				aria-label="Notifications"
			>
				<HugeiconsIcon icon={Notification03FreeIcons} className="size-4" strokeWidth={2} />
				{notifications.length > 0 ? (
					<Badge className="bg-primary text-primary-foreground absolute -top-1 -right-1 size-4 justify-center p-0 text-[9px]">
						{notifications.length > 9 ? "9+" : notifications.length}
					</Badge>
				) : null}
			</PopoverTrigger>
			<PopoverContent side="bottom" align="end" className="w-80 p-0">
				<div className="border-border flex items-center justify-between border-b px-4 py-3">
					<span className="text-sm font-semibold">Notifications</span>
					{canMarkMessagesRead ? (
						<button
							type="button"
							className="text-accent text-xs font-medium hover:underline disabled:opacity-50"
							disabled={markRead.isPending}
							onClick={handleMarkMessagesRead}
						>
							{markRead.isPending ? "Saving…" : "Mark messages read"}
						</button>
					) : null}
				</div>
				<div className="max-h-72 space-y-1 overflow-y-auto p-2">
					{isLoading ? (
						<p className="text-muted-foreground px-2 py-6 text-center text-sm">Loading…</p>
					) : notifications.length === 0 ? (
						<p className="text-muted-foreground px-2 py-6 text-center text-sm">
							No new notifications.
						</p>
					) : (
						notifications.map(item => (
							<NotificationRow key={item.id} item={item} markRead={markRead} />
						))
					)}
				</div>
			</PopoverContent>
		</Popover>
	)
}
