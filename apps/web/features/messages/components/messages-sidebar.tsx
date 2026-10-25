"use client"

import * as React from "react"
import { ArrowRight01Icon, FilterIcon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isToday } from "date-fns"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Input } from "@/core/components/ui/input"
import { cn, getInitials } from "@/core/lib/utils"
import {
	getPeerKind,
	getPeerName,
	getPeerSupportTag,
	type Conversation,
} from "@/features/messages/api/messages.hooks"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	isQuanbyLegalConversation,
	QUANBY_LEGAL_SENDER_INITIALS,
	systemSenderDisplayName,
} from "@/features/messages/lib/quanby-legal-messages"

type ThreadFilter = "all" | "enp" | "support" | "other"

const SUPPORT_KINDS = new Set(["tech", "sales", "accounting", "warehouse", "ena", "secretary"])

function formatThreadTime(iso: string | Date | null): string {
	if (!iso) return ""
	try {
		const date = typeof iso === "string" ? new Date(iso) : iso
		if (Number.isNaN(date.getTime())) return ""
		if (isToday(date)) return format(date, "h:mm a")
		return format(date, "MMM d")
	} catch {
		return ""
	}
}

function threadBucket(
	conversation: Conversation,
	currentUserId: string
): Exclude<ThreadFilter, "all"> {
	const kind = getPeerKind(conversation, currentUserId)
	if (kind === "enp") return "enp"
	if ((kind && SUPPORT_KINDS.has(kind)) || getPeerSupportTag(conversation, currentUserId)) {
		return "support"
	}
	return "other"
}

export function MessagesSidebar() {
	const { conversations, loadingConversations, selectedId, setSelectedId, userId } =
		useMessagesContext()
	const [search, setSearch] = React.useState("")
	const [filter, setFilter] = React.useState<ThreadFilter>("all")

	const counts = React.useMemo(() => {
		const next = { enp: 0, support: 0, other: 0 }
		if (!userId) return next
		for (const conversation of conversations) {
			next[threadBucket(conversation, userId)] += 1
		}
		return next
	}, [conversations, userId])

	const filteredConversations = React.useMemo(() => {
		const normalized = search.trim().toLowerCase()
		const list = conversations.filter(conversation => {
			if (userId && filter !== "all" && threadBucket(conversation, userId) !== filter) return false
			if (!normalized) return true
			const peer = userId ? getPeerName(conversation, userId) : ""
			const preview = conversation.lastMessagePreview ?? ""
			return peer.toLowerCase().includes(normalized) || preview.toLowerCase().includes(normalized)
		})

		if (!userId) return list

		return [...list].sort((a, b) => {
			const aIsQuanby = isQuanbyLegalConversation(a, userId)
			const bIsQuanby = isQuanbyLegalConversation(b, userId)
			if (aIsQuanby !== bIsQuanby) return aIsQuanby ? -1 : 1
			return 0
		})
	}, [conversations, filter, search, userId])

	const filters: { id: ThreadFilter; label: string }[] = [
		{ id: "all", label: "All" },
		{ id: "enp", label: `ENP (${counts.enp})` },
		{ id: "support", label: `Support (${counts.support})` },
		{ id: "other", label: `Other (${counts.other})` },
	]

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden">
			<div className="space-y-3 border-b px-3 py-3">
				<div className="flex items-center gap-2">
					<div className="relative min-w-0 flex-1">
						<HugeiconsIcon
							icon={Search01Icon}
							className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
						/>
						<Input
							placeholder="Search conversations..."
							className="bg-muted/40 h-9 rounded-full pl-9 text-xs"
							value={search}
							onChange={event => setSearch(event.target.value)}
						/>
					</div>
					<button
						type="button"
						aria-label="Show all conversations"
						onClick={() => setFilter("all")}
						className="text-muted-foreground hover:bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg border"
					>
						<HugeiconsIcon icon={FilterIcon} className="size-4" />
					</button>
				</div>
				<div className="flex flex-wrap gap-1.5">
					{filters.map(item => (
						<button
							key={item.id}
							type="button"
							onClick={() => setFilter(item.id)}
							className={cn(
								"rounded-full px-3 py-1 text-xs font-medium",
								filter === item.id
									? "bg-primary text-primary-foreground"
									: "bg-muted text-muted-foreground hover:bg-muted/80"
							)}
						>
							{item.label}
						</button>
					))}
				</div>
			</div>

			<div className="flex-1 overflow-y-auto">
				{loadingConversations ? (
					<p className="text-muted-foreground p-3 text-xs">Loading…</p>
				) : filteredConversations.length === 0 ? (
					<p className="text-muted-foreground p-3 text-xs">
						{search.trim() || filter !== "all"
							? "No conversations matched."
							: "No conversations yet."}
					</p>
				) : (
					filteredConversations.map(conversation => (
						<ConversationRow
							key={conversation.id}
							conversation={conversation}
							currentUserId={userId}
							isActive={conversation.id === selectedId}
							onClick={() => setSelectedId(conversation.id)}
						/>
					))
				)}
			</div>
		</div>
	)
}

function ConversationRow({
	conversation,
	currentUserId,
	isActive,
	onClick,
}: {
	conversation: Conversation
	currentUserId: string
	isActive: boolean
	onClick: () => void
}) {
	const peer = currentUserId
		? systemSenderDisplayName(getPeerName(conversation, currentUserId))
		: "…"
	const isQuanbyLegal =
		Boolean(currentUserId) && isQuanbyLegalConversation(conversation, currentUserId)
	const bucket = currentUserId ? threadBucket(conversation, currentUserId) : "other"
	const roleLabel = isQuanbyLegal
		? "System"
		: bucket === "enp"
			? "ENP"
			: bucket === "support"
				? "Support"
				: null

	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"flex w-full items-center gap-3 border-b px-3 py-3 text-left transition-colors",
				isActive ? "bg-primary/10" : "hover:bg-muted/60"
			)}
		>
			<Avatar size="sm">
				<AvatarFallback className={cn(isQuanbyLegal && "bg-[#0346b4] font-semibold text-white")}>
					{isQuanbyLegal ? QUANBY_LEGAL_SENDER_INITIALS : getInitials(peer)}
				</AvatarFallback>
			</Avatar>
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-1.5">
					<span className="truncate text-sm font-semibold">{peer}</span>
					{roleLabel ? (
						<Badge
							variant="secondary"
							className={cn(
								"px-1.5 py-0 text-[0.625rem]",
								roleLabel === "ENP" && "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-200",
								roleLabel === "Support" &&
									"bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
							)}
						>
							{roleLabel}
						</Badge>
					) : null}
				</div>
				<p className="text-muted-foreground truncate text-xs">
					{conversation.lastMessagePreview ?? "No messages yet"}
				</p>
			</div>
			<div className="flex shrink-0 flex-col items-end gap-1">
				<span className="text-muted-foreground text-[0.65rem]">
					{formatThreadTime(conversation.lastMessageAt)}
				</span>
				<div className="flex items-center gap-1">
					{conversation.unreadCount > 0 ? (
						<Badge variant="default" className="text-[0.625rem]">
							{conversation.unreadCount}
						</Badge>
					) : null}
					<HugeiconsIcon icon={ArrowRight01Icon} className="text-muted-foreground size-4" />
				</div>
			</div>
		</button>
	)
}
