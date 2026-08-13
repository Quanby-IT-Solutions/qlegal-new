"use client"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useAdminChatbotConversationQuery } from "@/features/admin/api/admin.hooks"

export function AdminChatbotConversationDetailContent({
	conversationId,
}: {
	conversationId: number
}) {
	const query = useAdminChatbotConversationQuery(conversationId)

	if (query.isPending) {
		return (
			<div className="space-y-2">
				<Skeleton className="h-16 w-full" />
				<Skeleton className="h-16 w-full" />
			</div>
		)
	}

	if (query.isError || !query.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				Could not load this conversation.
			</p>
		)
	}

	const conversation = query.data

	return (
		<Card>
			<CardHeader>
				<CardTitle>Session {conversation.sessionId}</CardTitle>
				<p className="text-muted-foreground text-sm">
					IP {conversation.ip} · started {new Date(conversation.startedAt).toLocaleString()}
				</p>
			</CardHeader>
			<CardContent className="space-y-4">
				{conversation.messages.map(message => (
					<div
						key={message.id}
						className={cn(
							"max-w-[80%] rounded-2xl border px-4 py-2.5 text-sm",
							message.role === "user" ? "bg-muted ml-auto" : "bg-primary/5 border-primary/10"
						)}
					>
						<p className="whitespace-pre-wrap">{message.content}</p>
						<div className="mt-1.5 flex items-center gap-2">
							<span className="text-muted-foreground text-xs">
								{new Date(message.createdAt).toLocaleTimeString()}
							</span>
							{message.matchedVia ? (
								<Badge
									variant={message.matchedVia === "out_of_scope" ? "destructive" : "outline"}
									className="text-[10px]"
								>
									{message.matchedVia}
									{message.topScore !== null ? ` · ${message.topScore.toFixed(2)}` : ""}
								</Badge>
							) : null}
							{message.section ? (
								<Badge variant="secondary" className="text-[10px]">
									{message.section}
								</Badge>
							) : null}
						</div>
					</div>
				))}
			</CardContent>
		</Card>
	)
}
