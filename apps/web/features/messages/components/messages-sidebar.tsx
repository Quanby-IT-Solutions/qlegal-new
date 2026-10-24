"use client"

import * as React from "react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, formatDistanceToNowStrict, isToday } from "date-fns"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Input } from "@/core/components/ui/input"
import { cn, getInitials } from "@/core/lib/utils"
import {
	getPeerName,
	getPeerSupportTag,
	getPeerVerified,
	type Conversation,
} from "@/features/messages/api/messages.hooks"
import { MessagesNewChatDialog } from "@/features/messages/components/messages-new-chat-dialog"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	isQuanbyLegalConversation,
	QUANBY_LEGAL_SENDER_INITIALS,
	systemSenderDisplayName,
} from "@/features/messages/lib/quanby-legal-messages"

function formatThreadTime(iso: string | Date | null): string {
	if (!iso) return ""
	try {
		const date = typeof iso === "string" ? new Date(iso) : iso
		const diffMs = Date.now() - date.getTime()
		if (diffMs < 60_000) return "Just now"
		if (isToday(date)) return formatDistanceToNowStrict(date, { addSuffix: false })
		return format(date, "MMM d")
	} catch {
		return ""
	}
}

export function MessagesSidebar() {
	const { conversations, loadingConversations, selectedId, setSelectedId, userId } =
		useMessagesContext()
	const [search, setSearch] = React.useState("")

	const filteredConversations = React.useMemo(() => {
		const normalized = search.trim().toLowerCase()
		const list = !normalized
			? conversations
			: conversations.filter(conversation => {
					const peer = userId ? getPeerName(conversation, userId) : ""
					const preview = conversation.lastMessagePreview ?? ""
					return (
						peer.toLowerCase().includes(normalized) || preview.toLowerCase().includes(normalized)
					)
				})

		if (!userId) return list

		return [...list].sort((a, b) => {
			const aIsQuanby = isQuanbyLegalConversation(a, userId)
			const bIsQuanby = isQuanbyLegalConversation(b, userId)
			if (aIsQuanby !== bIsQuanby) return aIsQuanby ? -1 : 1
			return 0
		})
	}, [conversations, search, userId])

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden">
			<div className="flex items-center justify-between border-b px-4 pt-3 pb-2">
				<p className="text-base font-semibold">QChat</p>
				<MessagesNewChatDialog />
			</div>

			<div className="border-b px-3 py-2">
				<div className="relative">
					<HugeiconsIcon
						icon={Search01Icon}
						className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
					/>
					<Input
						placeholder="Search messages…"
						className="bg-muted/40 h-8 pl-8 text-xs"
						value={search}
						onChange={event => setSearch(event.target.value)}
					/>
				</div>
			</div>

			<div className="flex-1 overflow-y-auto">
				{loadingConversations ? (
					<p className="text-muted-foreground p-3 text-xs">Loading…</p>
				) : filteredConversations.length === 0 ? (
					<p className="text-muted-foreground p-3 text-xs">
						{search.trim() ? "No conversations matched your search." : "No conversations yet."}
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
	const peerVerified = currentUserId ? getPeerVerified(conversation, currentUserId) : false
	const peerSupportTag = currentUserId ? getPeerSupportTag(conversation, currentUserId) : null
	const isQuanbyLegal =
		Boolean(currentUserId) && isQuanbyLegalConversation(conversation, currentUserId)

	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"flex w-full items-start gap-3 px-3 py-3 text-left transition-colors",
				isActive ? "bg-accent text-accent-foreground" : "hover:bg-muted"
			)}
		>
			<Avatar size="sm">
				<AvatarFallback className={cn(isQuanbyLegal && "bg-[#0346b4] font-semibold text-white")}>
					{isQuanbyLegal ? QUANBY_LEGAL_SENDER_INITIALS : getInitials(peer)}
				</AvatarFallback>
			</Avatar>
			<div className="min-w-0 flex-1">
				<div className="flex items-center justify-between gap-2">
					<div className="flex min-w-0 items-center gap-1">
						<span className="truncate text-sm font-medium">{peer}</span>
						{isQuanbyLegal ? (
							<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
								System
							</Badge>
						) : (
							<SupportPeerTag tag={peerSupportTag} />
						)}
						{!isQuanbyLegal && !peerSupportTag && peerVerified ? (
							<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
								Verified
							</Badge>
						) : null}
					</div>
					<span
						className={cn(
							"shrink-0 text-[0.625rem]",
							isActive ? "text-accent-foreground/70" : "text-muted-foreground"
						)}
					>
						{formatThreadTime(conversation.lastMessageAt)}
					</span>
				</div>
				<div className="flex items-center justify-between gap-2">
					<p
						className={cn(
							"truncate text-xs",
							isActive ? "text-accent-foreground/80" : "text-muted-foreground"
						)}
					>
						{conversation.lastMessagePreview ?? "No messages yet"}
					</p>
					{conversation.unreadCount > 0 && (
						<Badge variant="default" className="shrink-0 text-[0.625rem]">
							{conversation.unreadCount}
						</Badge>
					)}
				</div>
			</div>
		</button>
	)
}
