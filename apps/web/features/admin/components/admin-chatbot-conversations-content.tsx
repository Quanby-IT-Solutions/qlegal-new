"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminChatbotConversationsQuery } from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 20

export function AdminChatbotConversationsContent() {
	const router = useRouter()
	const [page, setPage] = React.useState(0)
	const offset = page * PAGE_SIZE
	const listQuery = useAdminChatbotConversationsQuery({ limit: PAGE_SIZE, offset })

	const items = listQuery.data?.items ?? []
	const total = listQuery.data?.total ?? 0

	return (
		<Card>
			<CardHeader>
				<CardTitle>Chatbot conversations</CardTitle>
				<p className="text-muted-foreground mt-1 text-sm">
					Every session the public chatbot widget has logged, most recent first.
				</p>
			</CardHeader>
			<CardContent>
				{listQuery.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No conversations logged yet.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Started</TableHead>
									<TableHead>Last message</TableHead>
									<TableHead>IP</TableHead>
									<TableHead>Messages</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(conversation => (
									<TableRow key={conversation.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(conversation.startedAt).toLocaleString()}
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(conversation.lastMessageAt).toLocaleString()}
										</TableCell>
										<TableCell className="text-sm">{conversation.ip}</TableCell>
										<TableCell className="text-sm">{conversation.messageCount}</TableCell>
										<TableCell>
											{conversation.hasOutOfScope ? (
												<Badge variant="destructive">Unanswered question</Badge>
											) : null}
										</TableCell>
										<TableCell className="text-right">
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() =>
													router.push(`/admin/chatbot/conversations/${conversation.id}`)
												}
											>
												View
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {offset + 1}-{Math.min(offset + items.length, total)} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page === 0}
									onClick={() => setPage(p => Math.max(0, p - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={offset + PAGE_SIZE >= total}
									onClick={() => setPage(p => p + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
		</Card>
	)
}
