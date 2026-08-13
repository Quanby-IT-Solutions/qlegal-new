"use client"

import * as React from "react"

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
import { useAdminChatbotUnansweredQuestionsQuery } from "@/features/admin/api/admin.hooks"

import { AdminChatbotKnowledgeFormDialog } from "./admin-chatbot-knowledge-form-dialog"

const PAGE_SIZE = 20

export function AdminChatbotUnansweredContent() {
	const [page, setPage] = React.useState(0)
	const [seedQuestion, setSeedQuestion] = React.useState<string>()
	const offset = page * PAGE_SIZE
	const listQuery = useAdminChatbotUnansweredQuestionsQuery({ limit: PAGE_SIZE, offset })

	const items = listQuery.data?.items ?? []
	const total = listQuery.data?.total ?? 0

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>Unanswered questions</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Questions the chatbot couldn&apos;t answer from the knowledge base, grouped by exact
						text and sorted by how often they came up. Add the common ones to the knowledge base
						to close the gap.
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
						<p className="text-muted-foreground text-sm">
							No unanswered questions logged — the chatbot has been answering everything it&apos;s
							been asked.
						</p>
					) : (
						<>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Question</TableHead>
										<TableHead className="text-right">Asked</TableHead>
										<TableHead className="text-right">Last asked</TableHead>
										<TableHead className="text-right">Action</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{items.map(row => (
										<TableRow key={row.question}>
											<TableCell className="max-w-md text-sm">{row.question}</TableCell>
											<TableCell className="text-right">
												<Badge variant={row.occurrences > 1 ? "default" : "outline"}>
													{row.occurrences}×
												</Badge>
											</TableCell>
											<TableCell className="text-muted-foreground text-right text-sm whitespace-nowrap">
												{new Date(row.lastAskedAt).toLocaleString()}
											</TableCell>
											<TableCell className="text-right">
												<Button
													type="button"
													variant="outline"
													size="sm"
													onClick={() => setSeedQuestion(row.question)}
												>
													Add to knowledge base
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

			<AdminChatbotKnowledgeFormDialog
				open={seedQuestion !== undefined}
				onOpenChange={open => {
					if (!open) setSeedQuestion(undefined)
				}}
				initialQuestion={seedQuestion}
			/>
		</>
	)
}
