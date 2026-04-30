"use client"

import * as React from "react"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Separator } from "@/core/components/ui/separator"
import { cn, getInitials } from "@/core/lib/utils"
import {
	CURRENT_USER_ID,
	FIXTURE_CONVERSATIONS,
	FIXTURE_MESSAGES,
	type Conversation,
	type DirectMessage,
} from "@/features/messages/lib/fixtures"

export function MessagesContent() {
	const [selectedId, setSelectedId] = React.useState<string>(FIXTURE_CONVERSATIONS[0]?.id ?? "")
	const [messages, setMessages] = React.useState<Record<string, DirectMessage[]>>(FIXTURE_MESSAGES)
	const [draft, setDraft] = React.useState("")
	const scrollRef = React.useRef<HTMLDivElement>(null)

	const selected = FIXTURE_CONVERSATIONS.find(c => c.id === selectedId)
	const thread = messages[selectedId] ?? []

	React.useEffect(() => {
		scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
	}, [thread.length])

	function handleSend() {
		const text = draft.trim()
		if (!text || !selectedId) return
		const msg: DirectMessage = {
			id: `dm-${Date.now()}`,
			conversationId: selectedId,
			senderId: CURRENT_USER_ID,
			senderName: "You",
			text,
			timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
			read: true,
		}
		setMessages(prev => ({ ...prev, [selectedId]: [...(prev[selectedId] ?? []), msg] }))
		setDraft("")
	}

	return (
		<Card className="flex h-[calc(100vh-12rem)] overflow-hidden">
			{/* Conversation list */}
			<div className="flex w-72 flex-col border-r lg:w-80">
				<div className="border-b p-3">
					<Input placeholder="Search conversations…" className="h-8 text-sm" />
				</div>
				<div className="flex-1 overflow-y-auto">
					{FIXTURE_CONVERSATIONS.map(conv => (
						<ConversationRow
							key={conv.id}
							conversation={conv}
							isActive={conv.id === selectedId}
							onClick={() => setSelectedId(conv.id)}
						/>
					))}
				</div>
			</div>

			{/* Thread view */}
			{selected ? (
				<div className="flex flex-1 flex-col">
					<div className="flex items-center gap-3 border-b px-4 py-3">
						<Avatar size="sm">
							<AvatarFallback>{getInitials(selected.participantName)}</AvatarFallback>
						</Avatar>
						<div className="flex-1">
							<p className="text-sm font-medium">{selected.participantName}</p>
							<p className="text-muted-foreground text-xs">
								{selected.isOnline ? "Online" : "Offline"}
							</p>
						</div>
					</div>

					<div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
						<div className="space-y-4">
							{thread.map(msg => (
								<MessageBubble key={msg.id} message={msg} />
							))}
						</div>
					</div>

					{/* Composer */}
					<Separator />
					<form
						className="flex items-center gap-2 p-3"
						onSubmit={e => {
							e.preventDefault()
							handleSend()
						}}
					>
						<Input
							placeholder="Type a message…"
							value={draft}
							onChange={e => setDraft(e.target.value)}
							className="flex-1"
						/>
						<Button type="submit" size="sm" disabled={!draft.trim()}>
							Send
						</Button>
					</form>
				</div>
			) : (
				<div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
					Select a conversation to start messaging.
				</div>
			)}
		</Card>
	)
}

function ConversationRow({
	conversation,
	isActive,
	onClick,
}: {
	conversation: Conversation
	isActive: boolean
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				"flex w-full items-start gap-3 px-3 py-3 text-left transition-colors",
				isActive ? "bg-accent" : "hover:bg-muted"
			)}
		>
			<div className="relative">
				<Avatar size="sm">
					<AvatarFallback>{getInitials(conversation.participantName)}</AvatarFallback>
				</Avatar>
				{conversation.isOnline && (
					<span className="bg-emerald-500 ring-background absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2" />
				)}
			</div>
			<div className="min-w-0 flex-1">
				<div className="flex items-center justify-between">
					<span className="truncate text-sm font-medium">{conversation.participantName}</span>
					<span className="text-muted-foreground ml-2 shrink-0 text-xs">
						{conversation.lastMessageTime}
					</span>
				</div>
				<div className="flex items-center justify-between">
					<p className="text-muted-foreground truncate text-xs">{conversation.lastMessage}</p>
					{conversation.unreadCount > 0 && (
						<Badge variant="default" className="ml-2 shrink-0 text-[10px]">
							{conversation.unreadCount}
						</Badge>
					)}
				</div>
			</div>
		</button>
	)
}

function MessageBubble({ message }: { message: DirectMessage }) {
	const isMe = message.senderId === CURRENT_USER_ID

	return (
		<div className={cn("flex", isMe ? "justify-end" : "justify-start")}>
			<div
				className={cn(
					"max-w-[70%] rounded-2xl px-4 py-2",
					isMe ? "bg-primary text-primary-foreground" : "bg-muted"
				)}
			>
				{!isMe && <p className="mb-0.5 text-xs font-medium">{message.senderName}</p>}
				<p className="text-sm">{message.text}</p>
				<div
					className={cn(
						"mt-1 flex items-center gap-1 text-[10px]",
						isMe ? "text-primary-foreground/70 justify-end" : "text-muted-foreground"
					)}
				>
					<span>{message.timestamp}</span>
					{isMe && <span>{message.read ? "✓✓" : "✓"}</span>}
				</div>
			</div>
		</div>
	)
}
