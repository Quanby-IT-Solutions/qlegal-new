"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Separator } from "@/core/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"

import type { ChatMessage, Participant, SessionDocument, SidePanelTab } from "../lib/fixtures"

interface SessionRoomProps {
	participants: Participant[]
	documents: SessionDocument[]
	chat: ChatMessage[]
	isMicOn: boolean
	isCameraOn: boolean
	sidePanelTab: SidePanelTab
	showSignPanel: boolean
	isEnp: boolean
	onToggleMic: () => void
	onToggleCamera: () => void
	onLeave: () => void
	onOpenSignPanel: () => void
	onEndSession: () => void
	onSidePanelTabChange: (tab: SidePanelTab) => void
	onSendChat: (text: string) => void
}

function VideoTile({ participant }: { participant: Participant }) {
	const roleLabel =
		participant.role === "enp" ? "Notary" : participant.role === "client" ? "Client" : "Witness"

	return (
		<div className="bg-muted relative flex aspect-video items-center justify-center rounded-lg border">
			{participant.isCameraOff ? (
				<div className="text-muted-foreground text-center text-sm">
					<div className="text-2xl">📷</div>
					Camera off
				</div>
			) : (
				<div className="text-muted-foreground text-center text-sm">
					<div className="bg-primary/10 text-primary mx-auto mb-1 flex size-12 items-center justify-center rounded-full text-lg font-semibold">
						{participant.name[0]}
					</div>
					Video Feed
				</div>
			)}
			<div className="absolute bottom-2 left-2 flex items-center gap-1">
				<Badge variant="secondary" className="text-[10px]">
					{participant.name}
				</Badge>
				<Badge variant="outline" className="text-[10px]">
					{roleLabel}
				</Badge>
				{participant.isMuted && (
					<Badge variant="destructive" className="text-[10px]">
						Muted
					</Badge>
				)}
			</div>
		</div>
	)
}

function DocumentsList({ documents }: { documents: SessionDocument[] }) {
	return (
		<div className="space-y-2">
			{documents.map(doc => (
				<div
					key={doc.id}
					className="bg-muted/50 flex items-center justify-between rounded-md px-3 py-2"
				>
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-medium">{doc.name}</p>
						<p className="text-muted-foreground text-xs">
							{doc.size} · {doc.uploadedBy}
						</p>
					</div>
					<Badge
						variant={
							doc.status === "signed"
								? "default"
								: doc.status === "rejected"
									? "destructive"
									: "outline"
						}
						className="text-[10px]"
					>
						{doc.status}
					</Badge>
				</div>
			))}
		</div>
	)
}

function ChatPanel({
	messages,
	onSendChat,
}: {
	messages: ChatMessage[]
	onSendChat: (text: string) => void
}) {
	const [text, setText] = React.useState("")

	function handleSend(e: React.FormEvent) {
		e.preventDefault()
		if (!text.trim()) return
		onSendChat(text.trim())
		setText("")
	}

	return (
		<div className="flex h-full flex-col">
			<div className="flex-1 space-y-2 overflow-y-auto">
				{messages.map(msg => (
					<div key={msg.id}>
						<div className="flex items-baseline gap-1.5">
							<span className="text-xs font-medium">{msg.senderName}</span>
							<span className="text-muted-foreground text-[10px]">{msg.timestamp}</span>
						</div>
						<p className="text-sm">{msg.text}</p>
					</div>
				))}
			</div>
			<form onSubmit={handleSend} className="mt-2 flex gap-2">
				<Input
					placeholder="Type a message…"
					value={text}
					onChange={e => setText(e.target.value)}
					className="flex-1"
				/>
				<Button type="submit" size="sm" disabled={!text.trim()}>
					Send
				</Button>
			</form>
		</div>
	)
}

export function SessionRoom({
	participants,
	documents,
	chat,
	isMicOn,
	isCameraOn,
	sidePanelTab,
	showSignPanel,
	isEnp,
	onToggleMic,
	onToggleCamera,
	onLeave,
	onOpenSignPanel,
	onEndSession,
	onSidePanelTabChange,
	onSendChat,
}: SessionRoomProps) {
	return (
		<div className="flex h-[calc(100vh-10rem)] flex-col gap-4 lg:flex-row">
			{/* Main video area */}
			<div className="flex flex-1 flex-col gap-4">
				<div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{participants.map(p => (
						<VideoTile key={p.id} participant={p} />
					))}
				</div>

				{/* Sign panel overlay */}
				{showSignPanel && (
					<Card className="border-primary/30 bg-primary/5">
						<CardContent className="py-4 text-center">
							<p className="text-sm font-medium">Digital Signature Panel</p>
							<p className="text-muted-foreground mt-1 text-xs">
								Signature capture would render here (e-signature pad integration).
							</p>
						</CardContent>
					</Card>
				)}

				{/* Bottom controls */}
				<div className="flex items-center justify-center gap-2 rounded-lg border p-3">
					<Button size="sm" variant={isMicOn ? "outline" : "destructive"} onClick={onToggleMic}>
						{isMicOn ? "🎤 Mic On" : "🎤 Mic Off"}
					</Button>
					<Button
						size="sm"
						variant={isCameraOn ? "outline" : "destructive"}
						onClick={onToggleCamera}
					>
						{isCameraOn ? "📷 Camera On" : "📷 Camera Off"}
					</Button>

					<Separator orientation="vertical" className="mx-1 h-6" />

					{isEnp && (
						<Button size="sm" variant="secondary" onClick={onOpenSignPanel}>
							✍️ Sign Panel
						</Button>
					)}

					<Button size="sm" variant="outline" onClick={onLeave}>
						Leave
					</Button>

					{isEnp && (
						<Button size="sm" variant="destructive" onClick={onEndSession}>
							End Session
						</Button>
					)}
				</div>
			</div>

			{/* Side panel */}
			<div className="w-full shrink-0 lg:w-80">
				<Card className="flex h-full flex-col">
					<CardHeader className="pb-0">
						<Tabs value={sidePanelTab} onValueChange={v => onSidePanelTabChange(v as SidePanelTab)}>
							<TabsList className="w-full">
								<TabsTrigger value="documents" className="flex-1">
									Documents
								</TabsTrigger>
								<TabsTrigger value="chat" className="flex-1">
									Chat
								</TabsTrigger>
							</TabsList>

							<TabsContent value="documents" className="pt-2">
								<DocumentsList documents={documents} />
							</TabsContent>

							<TabsContent value="chat" className="min-h-[300px] pt-2">
								<ChatPanel messages={chat} onSendChat={onSendChat} />
							</TabsContent>
						</Tabs>
					</CardHeader>
				</Card>
			</div>
		</div>
	)
}
