"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@/core/components/ui/empty"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { CopyableValue } from "@/features/document-verification/qsign/components/verification-ui"
import {
	formatManilaDate,
	formatManilaDateTime,
} from "@/features/document-verification/qsign/lib/format"

import { useNotarizedDocumentsQuery } from "../api/notarized-revisions.hooks"
import { revisionColumn } from "../lib/revision-labels"
import { ScUploadBadge } from "./sc-upload-status"

const PAGE_SIZE = 25

export function NotarizedDocumentsList() {
	const [q, setQ] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [from, setFrom] = React.useState("")
	const [to, setTo] = React.useState("")
	const [page, setPage] = React.useState(1)

	React.useEffect(() => {
		const timer = setTimeout(() => {
			setSearch(q.trim())
			setPage(1)
		}, 300)
		return () => clearTimeout(timer)
	}, [q])

	const query = useNotarizedDocumentsQuery({
		...(search ? { q: search } : {}),
		...(from ? { from } : {}),
		...(to ? { to } : {}),
		page,
		limit: PAGE_SIZE,
	})
	const items = query.data?.items ?? []
	const total = query.data?.total ?? 0
	const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
	const filtered = Boolean(search || from || to)

	const clear = () => {
		setQ("")
		setSearch("")
		setFrom("")
		setTo("")
		setPage(1)
	}

	return (
		<Card>
			<CardContent className="space-y-4">
				<div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
					<div className="space-y-1.5">
						<Label htmlFor="notarized-search">Search</Label>
						<Input
							id="notarized-search"
							value={q}
							onChange={event => setQ(event.target.value)}
							placeholder="QS code, title or ENP"
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="notarized-from">From</Label>
						<Input
							id="notarized-from"
							type="date"
							value={from}
							onChange={event => {
								setFrom(event.target.value)
								setPage(1)
							}}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="notarized-to">To</Label>
						<Input
							id="notarized-to"
							type="date"
							value={to}
							onChange={event => {
								setTo(event.target.value)
								setPage(1)
							}}
						/>
					</div>
				</div>

				{query.isError ? (
					<div
						role="alert"
						className="bg-destructive/10 dark:bg-destructive/20 flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm text-red-700 dark:text-red-300"
					>
						<span>The notarized documents could not be loaded.</span>
						<Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>
							Retry
						</Button>
					</div>
				) : query.isPending ? (
					<div className="space-y-2" aria-busy="true" aria-label="Loading documents">
						{Array.from({ length: 6 }, (_, index) => (
							<Skeleton key={index} className="h-10 w-full" />
						))}
					</div>
				) : items.length === 0 ? (
					<Empty>
						<EmptyHeader>
							<EmptyTitle>No documents found</EmptyTitle>
							<EmptyDescription>
								Try a different QS code, title, ENP or date range. Only sealed QSign packages can be
								corrected.
							</EmptyDescription>
						</EmptyHeader>
						{filtered ? (
							<EmptyContent>
								<Button type="button" variant="outline" onClick={clear}>
									Clear filters
								</Button>
							</EmptyContent>
						) : null}
					</Empty>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Document</TableHead>
									<TableHead>QS code</TableHead>
									<TableHead>ENP</TableHead>
									<TableHead>Sealed</TableHead>
									<TableHead>Revision</TableHead>
									<TableHead>SC upload</TableHead>
									<TableHead>ENB</TableHead>
									<TableHead>
										<span className="sr-only">Open</span>
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(row => {
									const revision = revisionColumn(row.currentRevisionNumber)
									return (
										<TableRow key={row.projectId}>
											<TableCell className="max-w-64">
												<span className="block truncate font-medium">{row.title}</span>
												{row.actType ? (
													<span className="text-muted-foreground block text-xs">{row.actType}</span>
												) : null}
											</TableCell>
											<TableCell className="font-mono text-xs">
												<CopyableValue value={row.currentCode} label="QS code" />
											</TableCell>
											<TableCell>{row.enpName}</TableCell>
											<TableCell className="whitespace-nowrap">
												{formatManilaDateTime(row.sealedAt)}
											</TableCell>
											<TableCell className="whitespace-nowrap">
												{revision.revised ? (
													<span className="flex items-center gap-1.5">
														<Badge variant="secondary">Revised</Badge>
														<span className="text-muted-foreground text-xs">
															{revision.label} · {formatManilaDate(row.revisedAt)}
														</span>
													</span>
												) : (
													<span className="text-muted-foreground text-xs">Original</span>
												)}
											</TableCell>
											<TableCell>
												<ScUploadBadge
													scUploadStatus={row.scUploadStatus}
													scStatus={row.scStatus}
													recordDiffers={row.scRecordDiffers === true}
												/>
											</TableCell>
											<TableCell className="text-xs">{row.enbEntryNumber ?? "—"}</TableCell>
											<TableCell className="text-right">
												<Button
													size="sm"
													variant="outline"
													nativeButton={false}
													render={
														<Link
															href={
																`/admin/notarized-documents/${encodeURIComponent(row.projectId)}` as Route
															}
														/>
													}
												>
													Open
												</Button>
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
						<div className="text-muted-foreground flex items-center justify-between gap-3 text-sm">
							<span>
								{total} document{total === 1 ? "" : "s"}
							</span>
							<div className="flex items-center gap-2">
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={page <= 1}
									onClick={() => setPage(current => current - 1)}
								>
									Previous
								</Button>
								<span>
									Page {page} of {pages}
								</span>
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={page >= pages}
									onClick={() => setPage(current => current + 1)}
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
