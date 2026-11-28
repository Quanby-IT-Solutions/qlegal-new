"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AdminNotarizedDocumentReadiness, AdminNotarizedDocumentRow } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminBackfillNotarizedDocumentMutation,
	useAdminBackfillNotarizedDocumentsBatchMutation,
	useAdminNotarizedDocumentBackfillsQuery,
} from "@/features/admin/api/admin-notarized-documents.hooks"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

const PAGE_SIZE = 25

type ReadinessFilter = AdminNotarizedDocumentReadiness | "all"

function readinessBadge(readiness: AdminNotarizedDocumentReadiness) {
	switch (readiness) {
		case "ready":
			return <Badge variant="default">Ready</Badge>
		case "needs_code":
			return <Badge variant="secondary">Needs code</Badge>
		case "needs_archive":
			return <Badge variant="secondary">Needs archive</Badge>
		case "needs_both":
			return <Badge variant="destructive">Needs both</Badge>
	}
}

function shortHash(sha256: string | null) {
	if (!sha256) return "—"
	return `${sha256.slice(0, 10)}…`
}

export function AdminNotarizedDocumentsContent() {
	const [q, setQ] = React.useState("")
	const [readiness, setReadiness] = React.useState<ReadinessFilter>("all")
	const [offset, setOffset] = React.useState(0)
	const [pendingId, setPendingId] = React.useState<string | null>(null)

	const listQ = useAdminNotarizedDocumentBackfillsQuery({
		limit: PAGE_SIZE,
		offset,
		readiness,
		q: q.trim() || undefined,
	})
	const backfillOne = useAdminBackfillNotarizedDocumentMutation()
	const backfillBatch = useAdminBackfillNotarizedDocumentsBatchMutation()

	const counts = listQ.data?.counts
	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0

	async function onBackfillOne(row: AdminNotarizedDocumentRow) {
		setPendingId(row.quicksignProjectId)
		try {
			const result = await backfillOne.mutateAsync({
				quicksignProjectId: row.quicksignProjectId,
			})
			toast.success(result.message)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Backfill failed"))
		} finally {
			setPendingId(null)
		}
	}

	async function onBackfillBatch() {
		try {
			const result = await backfillBatch.mutateAsync({
				limit: 10,
				readiness: "incomplete",
			})
			toast.success(
				`Processed ${result.processed}: ${result.succeeded} succeeded, ${result.failed} failed`
			)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Batch backfill failed"))
		}
	}

	return (
		<div className="space-y-6">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>All</CardDescription>
						<CardTitle className="text-2xl">{counts?.all ?? "—"}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Ready</CardDescription>
						<CardTitle className="text-2xl">{counts?.ready ?? "—"}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Needs code</CardDescription>
						<CardTitle className="text-2xl">{counts?.needs_code ?? "—"}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Needs archive</CardDescription>
						<CardTitle className="text-2xl">{counts?.needs_archive ?? "—"}</CardTitle>
					</CardHeader>
				</Card>
				<Card>
					<CardHeader className="pb-2">
						<CardDescription>Needs both</CardDescription>
						<CardTitle className="text-2xl">{counts?.needs_both ?? "—"}</CardTitle>
					</CardHeader>
				</Card>
			</div>

			<Card>
				<CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
					<div className="space-y-1">
						<CardTitle>DocOnChain notarized documents</CardTitle>
						<CardDescription>
							Backfill archived sealed PDFs and vault document codes so verify can later work
							without live DocOnChain.
						</CardDescription>
					</div>
					<Button
						onClick={() => void onBackfillBatch()}
						disabled={backfillBatch.isPending || backfillOne.isPending}
					>
						{backfillBatch.isPending ? "Backfilling…" : "Backfill next 10 incomplete"}
					</Button>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
						<div className="grid flex-1 gap-2">
							<Label htmlFor="notarized-docs-q">Search</Label>
							<Input
								id="notarized-docs-q"
								placeholder="Act number, title, notary, code…"
								value={q}
								onChange={e => {
									setOffset(0)
									setQ(e.target.value)
								}}
							/>
						</div>
						<div className="grid w-full gap-2 sm:w-56">
							<Label>Readiness</Label>
							<Select
								value={readiness}
								onValueChange={value => {
									setOffset(0)
									setReadiness(value as ReadinessFilter)
								}}
							>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All</SelectItem>
									<SelectItem value="ready">Ready</SelectItem>
									<SelectItem value="needs_code">Needs code</SelectItem>
									<SelectItem value="needs_archive">Needs archive</SelectItem>
									<SelectItem value="needs_both">Needs both</SelectItem>
								</SelectContent>
							</Select>
						</div>
					</div>

					{listQ.isError ? (
						<p className="text-destructive text-sm">
							{listQ.error instanceof Error ? listQ.error.message : "Failed to load documents."}
						</p>
					) : null}

					<div className="overflow-x-auto rounded-md border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Act / title</TableHead>
									<TableHead>Notary</TableHead>
									<TableHead>Code</TableHead>
									<TableHead>Archive</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{listQ.isPending ? (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground">
											Loading…
										</TableCell>
									</TableRow>
								) : items.length === 0 ? (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground">
											No notarized DocOnChain documents match this filter.
										</TableCell>
									</TableRow>
								) : (
									items.map(row => (
										<TableRow key={row.quicksignProjectId}>
											<TableCell>
												<div className="space-y-1">
													<div className="font-medium">
														{row.actNumber ?? "No act yet"}
													</div>
													<div className="text-muted-foreground max-w-64 truncate text-sm">
														{row.title}
													</div>
												</div>
											</TableCell>
											<TableCell>
												<div className="space-y-1">
													<div>{row.enpName}</div>
													<div className="text-muted-foreground text-xs">
														{row.enpEmail ?? "—"}
													</div>
												</div>
											</TableCell>
											<TableCell>
												{row.documentCode ? (
													<span className="font-mono text-xs">{row.documentCode}</span>
												) : (
													<span className="text-muted-foreground text-sm">Missing</span>
												)}
											</TableCell>
											<TableCell>
												{row.hasArchivedPdf ? (
													<div className="space-y-1">
														<div className="text-sm">Archived</div>
														<div className="text-muted-foreground font-mono text-xs">
															{shortHash(row.sha256)}
														</div>
													</div>
												) : (
													<span className="text-muted-foreground text-sm">Missing</span>
												)}
											</TableCell>
											<TableCell>{readinessBadge(row.readiness)}</TableCell>
											<TableCell className="text-right">
												<Button
													size="sm"
													variant={row.readiness === "ready" ? "outline" : "default"}
													disabled={
														backfillOne.isPending ||
														backfillBatch.isPending ||
														pendingId === row.quicksignProjectId
													}
													onClick={() => void onBackfillOne(row)}
												>
													{pendingId === row.quicksignProjectId
														? "Working…"
														: row.readiness === "ready"
															? "Re-check"
															: "Backfill"}
												</Button>
											</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>

					<div className="flex items-center justify-between gap-3">
						<p className="text-muted-foreground text-sm">
							Showing {items.length === 0 ? 0 : offset + 1}–
							{Math.min(offset + PAGE_SIZE, total)} of {total}
						</p>
						<div className="flex gap-2">
							<Button
								variant="outline"
								size="sm"
								disabled={offset === 0 || listQ.isPending}
								onClick={() => setOffset(v => Math.max(0, v - PAGE_SIZE))}
							>
								Previous
							</Button>
							<Button
								variant="outline"
								size="sm"
								disabled={offset + PAGE_SIZE >= total || listQ.isPending}
								onClick={() => setOffset(v => v + PAGE_SIZE)}
							>
								Next
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
