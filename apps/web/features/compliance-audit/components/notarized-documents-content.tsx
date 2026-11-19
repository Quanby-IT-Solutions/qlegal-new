"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	notifyNotarizedPdfOpenFailure,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import {
	useNotarizedDocumentQuery,
	useNotarizedDocumentsQuery,
} from "@/features/compliance-audit/api/compliance-audit.hooks"
import { IntegratedBundleActions } from "@/features/document-verification/components/integrated-bundle-actions"
import { getIntegratedComplianceBundleUrl } from "@/features/document-verification/lib/verify-document-api"
import { env } from "@/env"

function scStatusBadgeVariant(status: string): "default" | "secondary" | "destructive" {
	if (status === "sync_failed") return "destructive"
	if (status === "synced") return "default"
	return "secondary"
}

function formatExecutedAt(iso: string): string {
	return new Date(iso).toISOString().slice(0, 10)
}

function integratedBundleDownloadName(title: string): string {
	const name = title.trim() || "notarized-document.pdf"
	const pdfName = name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`
	return `${pdfName.replace(/\.pdf$/i, "")}-integrated-notarized-bundle.pdf`
}

export function NotarizedDocumentsContent({
	initialEnpUserId,
	initialBookNo,
	title = "Notarized Documents",
	showAuditTrailActions = false,
}: {
	initialEnpUserId?: string
	initialBookNo?: string
	title?: string
	showAuditTrailActions?: boolean
}) {
	const [enpUserId, setEnpUserId] = React.useState(initialEnpUserId ?? "")
	const [bookNo, setBookNo] = React.useState(initialBookNo ?? "")
	const [scStatus, setScStatus] = React.useState("")
	const [selectedId, setSelectedId] = React.useState<string | null>(null)
	const [offset, setOffset] = React.useState(0)
	const limit = 10
	const filter = React.useMemo(
		() => ({
			enpUserId: enpUserId.trim() || undefined,
			bookNo: bookNo.trim() || undefined,
			scStatus: scStatus.trim() ? (scStatus.trim() as never) : undefined,
			limit,
			offset,
		}),
		[bookNo, enpUserId, offset, scStatus]
	)
	const docs = useNotarizedDocumentsQuery(filter)
	const detail = useNotarizedDocumentQuery(selectedId)
	const rows = docs.data ?? []

	React.useEffect(() => {
		setOffset(0)
	}, [enpUserId, bookNo, scStatus])
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const [openingId, setOpeningId] = React.useState<string | null>(null)

	async function handleViewPdf(actId: string) {
		const viewHref = `${apiBase}/v1/compliance/documents/${actId}/notarized-pdf`
		setOpeningId(actId)
		try {
			await viewNotarizedPdfFromApiUrl(viewHref, { bypassCache: true })
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setOpeningId(null)
		}
	}

	/**
	 * The Supreme Court PDF/A copy (unencrypted), when the seal built one. The server answers
	 * 425 SC_PDFA_COPY_NOT_AVAILABLE otherwise, which shows as the usual open-failure toast.
	 */
	async function handleViewScCopy(actId: string) {
		const viewHref = `${apiBase}/v1/compliance/documents/${actId}/sc-pdf`
		setOpeningId(actId)
		try {
			await viewNotarizedPdfFromApiUrl(viewHref, { bypassCache: true })
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setOpeningId(null)
		}
	}

	return (
		<Card className="min-w-0 overflow-hidden">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
					<Input
						placeholder="ENP user ID"
						aria-label="Filter by ENP user ID"
						value={enpUserId}
						onChange={e => setEnpUserId(e.target.value)}
						className="min-w-0"
					/>
					<Input
						placeholder="Book no."
						aria-label="Filter by book number"
						value={bookNo}
						onChange={e => setBookNo(e.target.value)}
						className="min-w-0"
					/>
					<Input
						placeholder="SC status"
						aria-label="Filter by SC status"
						value={scStatus}
						onChange={e => setScStatus(e.target.value)}
						className="min-w-0 sm:col-span-2 xl:col-span-1"
					/>
				</div>

				{docs.isPending && <NotarizedDocumentsTableSkeleton />}

				{!docs.isPending && rows.length > 0 && (
					<div className="overflow-x-auto rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="min-w-[9rem]">Act</TableHead>
									<TableHead className="min-w-[10rem]">Document</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Book / page</TableHead>
									<TableHead>Executed</TableHead>
									<TableHead>SC status</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map(doc => (
									<TableRow key={doc.id} className="align-middle">
										<TableCell className="font-mono text-xs">{doc.actNumber}</TableCell>
										<TableCell className="max-w-[12rem] truncate text-xs" title={doc.title}>
											{doc.title}
										</TableCell>
										<TableCell className="text-xs capitalize">{doc.actType}</TableCell>
										<TableCell className="whitespace-nowrap text-xs">
											{doc.bookNo ?? "—"} / {doc.pageNo ?? "—"}
										</TableCell>
										<TableCell className="whitespace-nowrap text-xs">
											{formatExecutedAt(doc.executedAt)}
										</TableCell>
										<TableCell>
											<Badge
												variant={scStatusBadgeVariant(doc.scStatus)}
												className="text-[0.625rem] capitalize"
											>
												{doc.scStatus}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											<div className="flex justify-end gap-1.5">
												{doc.documentFileObjectId && showAuditTrailActions ? (
													<IntegratedBundleActions
														viewHref={getIntegratedComplianceBundleUrl(doc.id)}
														downloadHref={getIntegratedComplianceBundleUrl(doc.id, {
															download: true,
														})}
														downloadName={integratedBundleDownloadName(doc.title)}
														disabled={!doc.canViewDocument}
													/>
												) : doc.documentFileObjectId ? (
													<Button
														variant="outline"
														size="sm"
														className="h-7 px-2 text-xs"
														disabled={!doc.canViewDocument || openingId === doc.id}
														onClick={() => void handleViewPdf(doc.id)}
													>
														{openingId === doc.id ? "..." : "View PDF"}
													</Button>
												) : (
													<span className="text-muted-foreground text-xs">No PDF</span>
												)}
												{doc.documentFileObjectId ? (
													<Button
														variant="outline"
														size="sm"
														className="h-7 px-2 text-xs"
														disabled={!doc.canViewDocument || openingId === doc.id}
														onClick={() => void handleViewScCopy(doc.id)}
														title="Unencrypted PDF/A copy sent to the Supreme Court (QSign seals)"
													>
														SC copy
													</Button>
												) : null}
												<Button
													variant="ghost"
													size="sm"
													className="h-7 px-2 text-xs"
													onClick={() => setSelectedId(doc.id)}
												>
													Details
												</Button>
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}

				{!docs.isPending && !docs.isError && rows.length === 0 && (
					<p className="text-muted-foreground py-6 text-center text-sm">
						No documents match the current filters.
					</p>
				)}

				{(rows.length > 0 || offset > 0) && (
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-muted-foreground text-xs">
							{rows.length > 0
								? `Showing ${offset + 1}–${offset + rows.length}`
								: "No more documents on this page"}
						</p>
						<div className="flex gap-2">
							<Button
								variant="outline"
								size="sm"
								disabled={offset === 0 || docs.isPending}
								onClick={() => setOffset(Math.max(0, offset - limit))}
							>
								Previous
							</Button>
							<Button
								variant="outline"
								size="sm"
								disabled={rows.length < limit || docs.isPending}
								onClick={() => setOffset(offset + limit)}
							>
								Next
							</Button>
						</div>
					</div>
				)}
			</CardContent>
			<Dialog open={Boolean(selectedId)} onOpenChange={open => !open && setSelectedId(null)}>
				<DialogContent className="max-h-[min(90vh,640px)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto sm:w-full">
					<DialogHeader>
						<DialogTitle>Document detail</DialogTitle>
					</DialogHeader>
					{detail.isPending && (
						<p className="text-muted-foreground text-sm">Loading logged detail…</p>
					)}
					{detail.data && (
						<div className="space-y-2 text-sm">
							<p className="break-words font-medium">{detail.data.title}</p>
							<p>
								Act {detail.data.actNumber} - {detail.data.actType}
							</p>
							<p className="text-muted-foreground">ENP: {detail.data.enpName}</p>
							<p className="text-muted-foreground break-all">
								Linked file: {detail.data.documentFileObjectId ?? "—"}
							</p>
							<p className="text-muted-foreground">
								Source document: {detail.data.hasDocument ? "Linked" : "Not linked"}
							</p>
							{detail.data.notViewableReason && (
								<p className="text-destructive text-xs">{detail.data.notViewableReason}</p>
							)}
							{!showAuditTrailActions && detail.data.documentFileObjectId && (
								<Button
									variant="outline"
									size="sm"
									className="mt-2 w-full sm:w-auto"
									disabled={!detail.data.canViewDocument || openingId === detail.data.id}
									onClick={() => void handleViewPdf(detail.data!.id)}
								>
									{openingId === detail.data.id ? "Loading..." : "View notarized PDF"}
								</Button>
							)}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</Card>
	)
}

function NotarizedDocumentsTableSkeleton() {
	return (
		<div className="overflow-x-auto rounded-lg border">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="min-w-[9rem]">Act</TableHead>
						<TableHead className="min-w-[10rem]">Document</TableHead>
						<TableHead>Type</TableHead>
						<TableHead>Book / page</TableHead>
						<TableHead>Executed</TableHead>
						<TableHead>SC status</TableHead>
						<TableHead className="text-right">Actions</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{Array.from({ length: 10 }).map((_, index) => (
						<TableRow key={index} className="align-middle">
							<TableCell>
								<Skeleton className="h-4 w-28 max-w-full" />
							</TableCell>
							<TableCell>
								<Skeleton className="h-4 w-40 max-w-full" />
							</TableCell>
							<TableCell>
								<Skeleton className="h-4 w-20 max-w-full" />
							</TableCell>
							<TableCell>
								<Skeleton className="h-4 w-24 max-w-full" />
							</TableCell>
							<TableCell>
								<Skeleton className="h-4 w-24 max-w-full" />
							</TableCell>
							<TableCell>
								<Skeleton className="h-5 w-20 rounded-full" />
							</TableCell>
							<TableCell>
								<div className="flex justify-end gap-1.5">
									<Skeleton className="h-7 w-20 rounded-md" />
									<Skeleton className="h-7 w-16 rounded-md" />
								</div>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	)
}
