"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import {
	applyBatchReviewDecisions,
	applyLayoutToCategory,
	BATCH_DOCUMENT_CATEGORIES,
	batchManifestCsvUrl,
	batchZipDownloadUrl,
	bulkUpdateBatchCategory,
	enqueueBatchSeal,
	formatBytesCompact,
	getBatchRequest,
	getBatchSealStatus,
	issueBatchQuote,
	listLayoutPresets,
	retryFailedBatchSealJobs,
	saveLayoutPreset,
	signAllBatchDocuments,
	type BatchRequestDetail,
	type BatchSealStatus,
	type LayoutOutlier,
	type LayoutPreset,
	type PageAnchorMode,
} from "../lib/batch-api"

export function BatchDetailWorkspace({
	requestId,
	userRole,
}: {
	requestId: string
	userRole: string
}) {
	const isEnp = ["enp", "attorney_enp", "admin", "super_admin"].includes(userRole)
	const [detail, setDetail] = React.useState<BatchRequestDetail | null>(null)
	const [loading, setLoading] = React.useState(true)
	const [activeCategory, setActiveCategory] = React.useState<string>("ALL")
	const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
	const [bulkCategory, setBulkCategory] = React.useState<string>(BATCH_DOCUMENT_CATEGORIES[0])

	// ENP Quote state
	const [perDocFeePhp, setPerDocFeePhp] = React.useState("150")
	const [paymentChannel, setPaymentChannel] = React.useState<"paymongo" | "billing_arrangement">("paymongo")
	const [billingAccountId, setBillingAccountId] = React.useState("")
	const [quoteNotes, setQuoteNotes] = React.useState("")

	// Layout anchoring + presets + outliers
	const [pageAnchor, setPageAnchor] = React.useState<PageAnchorMode>("last_page")
	const [pageOffset, setPageOffset] = React.useState("0")
	const [presets, setPresets] = React.useState<LayoutPreset[]>([])
	const [selectedPresetId, setSelectedPresetId] = React.useState("")
	const [presetName, setPresetName] = React.useState("")
	const [outliers, setOutliers] = React.useState<LayoutOutlier[]>([])

	// Signing & Sealing state
	const [typedSignature, setTypedSignature] = React.useState("")
	const [sealStatus, setSealStatus] = React.useState<BatchSealStatus | null>(null)
	const [busy, setBusy] = React.useState(false)

	const load = React.useCallback(
		async (cat = activeCategory) => {
			try {
				const d = await getBatchRequest(requestId, cat)
				setDetail(d)
				setSealStatus(d.sealStatus)
				if (d.postpaidBillingAccounts.length > 0 && !billingAccountId) {
					setBillingAccountId(d.postpaidBillingAccounts[0]!.id)
				}
				if (d.request.workspaceSubOrgId) {
					const p = await listLayoutPresets(d.request.workspaceSubOrgId, cat === "ALL" ? undefined : cat)
					setPresets(p.presets)
				}
			} catch (err) {
				toast.error(err instanceof Error ? err.message : "Failed to load batch")
			} finally {
				setLoading(false)
			}
		},
		[requestId, activeCategory, billingAccountId]
	)

	React.useEffect(() => {
		void load(activeCategory)
	}, [activeCategory, load])

	// Live poll sealing progress while jobs are queued or processing
	React.useEffect(() => {
		const apptId = detail?.request.appointmentId
		if (!apptId || !sealStatus || (sealStatus.queued === 0 && sealStatus.processing === 0)) return
		const timer = setInterval(() => {
			getBatchSealStatus(apptId)
				.then(next => setSealStatus(next))
				.catch(() => undefined)
		}, 2500)
		return () => clearInterval(timer)
	}, [detail?.request.appointmentId, sealStatus])

	if (loading) {
		return <div className="mx-auto max-w-6xl p-6 text-sm text-muted-foreground">Loading batch workspace…</div>
	}
	if (!detail) {
		return <div className="mx-auto max-w-6xl p-6 text-sm text-destructive">Batch request not found.</div>
	}

	const { request, summary, categoryCounts, files, postpaidBillingAccounts } = detail
	const appointmentId = request.appointmentId

	async function handleBulkCategory() {
		if (selectedIds.size === 0) return
		setBusy(true)
		try {
			const updated = await bulkUpdateBatchCategory(requestId, Array.from(selectedIds), bulkCategory)
			setDetail(updated)
			setSelectedIds(new Set())
			toast.success(`Updated category to "${bulkCategory}"`)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to update categories")
		} finally {
			setBusy(false)
		}
	}

	async function handleApproveAllClean() {
		setBusy(true)
		try {
			const updated = await applyBatchReviewDecisions(requestId, { approveAllClean: true })
			setDetail(updated)
			toast.success("All clean documents approved for batch quote.")
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to approve batch")
		} finally {
			setBusy(false)
		}
	}

	async function handleToggleExclude(fileObjectId: string, excluded: boolean) {
		const reason = excluded ? window.prompt("Reason for flagging/excluding this file (optional):") ?? "" : ""
		setBusy(true)
		try {
			const updated = await applyBatchReviewDecisions(requestId, {
				exclusions: [{ fileObjectId, excluded, reason }],
			})
			setDetail(updated)
			toast.success(excluded ? "File flagged & excluded from batch." : "File restored to batch.")
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Update failed")
		} finally {
			setBusy(false)
		}
	}

	async function handleIssueQuote() {
		setBusy(true)
		try {
			const updated = await issueBatchQuote(requestId, {
				perDocumentFeePhp: Number(perDocFeePhp) || 0,
				paymentChannel,
				billingAccountId: paymentChannel === "billing_arrangement" ? billingAccountId : null,
				quoteNotes: quoteNotes.trim() || undefined,
			})
			setDetail(updated)
			toast.success("Single batch quote issued!")
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to issue quote")
		} finally {
			setBusy(false)
		}
	}

	async function handleApplyLayout(applyToAllCategories: boolean) {
		if (!appointmentId) {
			toast.error("An approved appointment is required before applying signing layout.")
			return
		}
		setBusy(true)
		try {
			const sampleFileId = files[0]?.fileObjectId ?? null
			const defaultFields: LayoutPreset["fieldsJson"] = [
				{ role: "principal", type: "signature", x: 64, y: 120, width: 170, height: 52, rotation: 0, label: "Principal Signature" },
				{ role: "notary", type: "signature", x: 360, y: 120, width: 180, height: 56, rotation: 0, label: "ENP Seal & Signature" },
			]
			const res = await applyLayoutToCategory(appointmentId, {
				category: applyToAllCategories ? "ALL" : activeCategory,
				presetId: selectedPresetId || null,
				sourceFileObjectId: selectedPresetId ? null : sampleFileId,
				pageAnchor,
				pageOffset: Number(pageOffset) || 0,
				fields: selectedPresetId ? undefined : defaultFields,
			})
			setOutliers(res.outliers)
			if (res.outliers.length > 0) {
				toast.warning(`Applied layout to ${res.appliedCount} docs — ${res.outliers.length} layout outlier(s) flagged for spot-check.`)
			} else {
				toast.success(`Applied layout to ${res.appliedCount} docs with 0 page-size outliers!`)
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to apply layout")
		} finally {
			setBusy(false)
		}
	}

	async function handleSavePreset() {
		const cat = activeCategory === "ALL" ? files[0]?.documentCategory ?? "Affidavit" : activeCategory
		setBusy(true)
		try {
			const saved = await saveLayoutPreset({
				subOrgId: request.workspaceSubOrgId ?? undefined,
				category: cat,
				presetName: presetName.trim() || `${cat} Standard`,
				pageAnchor,
				pageOffset: Number(pageOffset) || 0,
				fields: [
					{ role: "principal", type: "signature", x: 64, y: 120, width: 170, height: 52, rotation: 0, label: "Principal Signature" },
					{ role: "notary", type: "signature", x: 360, y: 120, width: 180, height: 56, rotation: 0, label: "ENP Seal & Signature" },
				],
			})
			setPresets(prev => [saved.preset, ...prev.filter(p => p.id !== saved.preset.id)])
			setPresetName("")
			toast.success(`Saved category preset "${saved.preset.presetName}" for future batches.`)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save preset")
		} finally {
			setBusy(false)
		}
	}

	async function handleClientSignAll() {
		if (!appointmentId) return
		if (!typedSignature.trim()) {
			toast.error("Enter your full legal name to sign all batch documents.")
			return
		}
		setBusy(true)
		try {
			const res = await signAllBatchDocuments(appointmentId, {
				signatureType: "typed",
				signatureValue: typedSignature.trim(),
				assentVersionId: "qsign-batch-v1",
			})
			toast.success(`Signed ${res.signedDocs} / ${res.totalDocs} batch documents!`)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Batch signing failed")
		} finally {
			setBusy(false)
		}
	}

	async function handleSealBatch() {
		if (!appointmentId) return
		setBusy(true)
		try {
			const status = await enqueueBatchSeal(appointmentId, "qsign-batch-v1")
			setSealStatus(status)
			toast.success(`Queued ${status.total} documents for background notarization & sealing!`)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to queue batch sealing")
		} finally {
			setBusy(false)
		}
	}

	async function handleRetryFailed() {
		if (!appointmentId) return
		setBusy(true)
		try {
			const status = await retryFailedBatchSealJobs(appointmentId)
			setSealStatus(status)
			toast.success("Re-queued failed documents for sealing.")
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Retry failed")
		} finally {
			setBusy(false)
		}
	}

	const estimatedTotalPhp = (Number(perDocFeePhp) || 0) * summary.includedDocs

	return (
		<div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<div className="flex items-center gap-2">
						<h1 className="text-2xl font-semibold tracking-tight">{request.title}</h1>
						<Badge variant="secondary">{request.status}</Badge>
					</div>
					<p className="text-sm text-muted-foreground">
						{summary.includedDocs} included ({summary.excludedDocs} excluded) · {summary.totalPages} total pages · {categoryCounts.length} categories
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{appointmentId && (
						<>
							<a href={batchManifestCsvUrl(appointmentId)} className={buttonVariants({ variant: "outline" })}>Export Manifest (CSV)</a>
							<a href={batchZipDownloadUrl(appointmentId)} className={buttonVariants()}>Download All (ZIP)</a>
						</>
					)}
					<Link href="/batch-notarization" className={buttonVariants({ variant: "ghost" })}>All Batches</Link>
				</div>
			</div>

			{/* Category Filter Tabs (Client & ENP) */}
			<div className="flex flex-wrap items-center gap-2">
				<Button
					size="sm"
					variant={activeCategory === "ALL" ? "default" : "outline"}
					onClick={() => setActiveCategory("ALL")}
				>
					All ({summary.totalDocs})
				</Button>
				{categoryCounts.map(c => (
					<Button
						key={c.category}
						size="sm"
						variant={activeCategory === c.category ? "default" : "outline"}
						onClick={() => setActiveCategory(c.category)}
					>
						{c.category} ({c.count})
					</Button>
				))}
			</div>

			{/* ENP Review & Single Batch Quote */}
			{isEnp && (
				<Card>
					<CardHeader>
						<CardTitle>ENP Batch Review &amp; Single Quote</CardTitle>
						<CardDescription>
							Approve all clean documents at once or exclude individual exceptions below, then send one quote (upfront or enterprise postpaid).
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-4 md:grid-cols-4">
						<div className="space-y-1.5">
							<Label>Per-Document Rate (₱)</Label>
							<Input type="number" min="0" value={perDocFeePhp} onChange={e => setPerDocFeePhp(e.target.value)} />
							<p className="text-xs text-muted-foreground">
								Total: ₱{estimatedTotalPhp.toLocaleString("en-PH")} ({summary.includedDocs} docs)
							</p>
						</div>
						<div className="space-y-1.5">
							<Label>Billing Mode</Label>
							<select
								value={paymentChannel}
								onChange={e => setPaymentChannel(e.target.value as "paymongo" | "billing_arrangement")}
								className="h-9 w-full rounded-md border bg-background px-2 text-sm"
							>
								<option value="paymongo">Upfront Single Quote (PayMongo)</option>
								<option value="billing_arrangement" disabled={postpaidBillingAccounts.length === 0}>
									Enterprise Postpaid / Retainer ({postpaidBillingAccounts.length} active)
								</option>
							</select>
						</div>
						<div className="space-y-1.5">
							<Label>Quote Notes</Label>
							<Input value={quoteNotes} onChange={e => setQuoteNotes(e.target.value)} placeholder="Optional remarks" />
						</div>
						<div className="flex flex-col justify-end gap-2">
							<Button variant="outline" disabled={busy} onClick={() => void handleApproveAllClean()}>
								Approve All Clean Docs
							</Button>
							<Button disabled={busy} onClick={() => void handleIssueQuote()}>
								Issue Batch Quote
							</Button>
						</div>
					</CardContent>
				</Card>
			)}

			{/* Signing & Sealing Control Panel (Plot once -> Apply to Category -> Sign All -> Seal Batch) */}
			{appointmentId && (
				<Card>
					<CardHeader>
						<CardTitle>Batch Signing, Layout Anchoring &amp; Background Sealing</CardTitle>
						<CardDescription>
							Anchor signature &amp; seal placement to the last page across variable-length PDFs, auto-flag layout outliers, and seal in the background.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{isEnp && (
							<div className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-4">
								<div className="space-y-1.5">
									<Label>Page Anchor Rule</Label>
									<select
										value={pageAnchor}
										onChange={e => setPageAnchor(e.target.value as PageAnchorMode)}
										className="h-9 w-full rounded-md border bg-background px-2 text-sm"
									>
										<option value="last_page">Last Page (variable-length safe)</option>
										<option value="from_end">N Pages From End</option>
										<option value="fixed_page">Fixed Page Number</option>
									</select>
								</div>
								<div className="space-y-1.5">
									<Label>Offset / Page #</Label>
									<Input type="number" min="0" value={pageOffset} onChange={e => setPageOffset(e.target.value)} />
								</div>
								<div className="space-y-1.5">
									<Label>Enterprise Category Preset</Label>
									<select
										value={selectedPresetId}
										onChange={e => setSelectedPresetId(e.target.value)}
										className="h-9 w-full rounded-md border bg-background px-2 text-sm"
									>
										<option value="">Use sample doc / default anchor</option>
										{presets.map(p => (
											<option key={p.id} value={p.id}>
												{p.presetName} ({p.category})
											</option>
										))}
									</select>
								</div>
								<div className="flex flex-col justify-end gap-2">
									<Button size="sm" disabled={busy} onClick={() => void handleApplyLayout(false)}>
										Apply to {activeCategory === "ALL" ? "All Docs" : activeCategory}
									</Button>
									<div className="flex gap-1">
										<Input
											className="h-8 text-xs"
											placeholder="Save preset name…"
											value={presetName}
											onChange={e => setPresetName(e.target.value)}
										/>
										<Button size="sm" variant="outline" disabled={busy} onClick={() => void handleSavePreset()}>
											Save
										</Button>
									</div>
								</div>
							</div>
						)}

						{/* Automatic Layout Outlier Flagging */}
						{outliers.length > 0 && (
							<div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
								<div className="font-semibold text-amber-900 dark:text-amber-200">
									{outliers.length} Layout Outlier(s) Flagged — Spot-Check Recommended
								</div>
								<ul className="mt-1.5 list-disc space-y-1 pl-4">
									{outliers.map(o => (
										<li key={o.fileObjectId}>
											<span className="font-medium">{o.displayName}</span> (Page {o.targetPage}/{o.pageCount}):{" "}
											{o.reasons.join("; ")}
										</li>
									))}
								</ul>
							</div>
						)}

						{/* Client Sign All + ENP Seal Batch */}
						<div className="flex flex-wrap items-end justify-between gap-3">
							{!isEnp && (
								<div className="flex flex-wrap items-end gap-2">
									<div className="space-y-1">
										<Label>Type Full Legal Name to Sign All</Label>
										<Input
											value={typedSignature}
											onChange={e => setTypedSignature(e.target.value)}
											placeholder="Juan Dela Cruz"
										/>
									</div>
									<Button disabled={busy} onClick={() => void handleClientSignAll()}>
										Sign All {summary.includedDocs} Documents
									</Button>
								</div>
							)}
							{isEnp && (
								<div className="flex items-center gap-2">
									<Button disabled={busy} onClick={() => void handleSealBatch()}>
										Notarize &amp; Seal Batch ({summary.includedDocs} Docs)
									</Button>
									{sealStatus && sealStatus.failed > 0 && (
										<Button variant="outline" disabled={busy} onClick={() => void handleRetryFailed()}>
											Retry Failed ({sealStatus.failed})
										</Button>
									)}
								</div>
							)}
						</div>

						{/* Live Background Sealing Progress */}
						{sealStatus && sealStatus.total > 0 && (
							<div className="space-y-1.5 rounded-lg border bg-muted/40 p-3">
								<div className="flex justify-between text-xs font-medium">
									<span>Background Sealing Progress (SKIP LOCKED Queue)</span>
									<span>
										{sealStatus.completed} / {sealStatus.total} sealed
										{sealStatus.processing > 0 ? ` · ${sealStatus.processing} sealing…` : ""}
										{sealStatus.failed > 0 ? ` · ${sealStatus.failed} failed` : ""}
									</span>
								</div>
								<div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
									<div
										className="h-full bg-primary transition-all"
										style={{ width: `${Math.round((sealStatus.completed / sealStatus.total) * 100)}%` }}
									/>
								</div>
							</div>
						)}
					</CardContent>
				</Card>
			)}

			{/* Document Table with Bulk Category Edit & Per-Row Exception Toggle */}
			<Card>
				<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
					<div>
						<CardTitle>Documents ({files.length})</CardTitle>
						<CardDescription>Compact view — filter by category or select rows to re-categorize.</CardDescription>
					</div>
					{selectedIds.size > 0 && (
						<div className="flex items-center gap-2">
							<select
								value={bulkCategory}
								onChange={e => setBulkCategory(e.target.value)}
								className="h-8 rounded-md border bg-background px-2 text-xs"
							>
								{BATCH_DOCUMENT_CATEGORIES.map(c => (
									<option key={c} value={c}>
										{c}
									</option>
								))}
							</select>
							<Button size="sm" disabled={busy} onClick={() => void handleBulkCategory()}>
								Set Category ({selectedIds.size})
							</Button>
						</div>
					)}
				</CardHeader>
				<CardContent>
					<div className="max-h-[480px] overflow-auto rounded-lg border">
						<table className="w-full text-left text-xs">
							<thead className="sticky top-0 bg-muted/90 backdrop-blur">
								<tr className="border-b">
									<th className="w-8 p-2" />
									<th className="w-10 p-2">#</th>
									<th className="p-2">Filename</th>
									<th className="p-2">Category</th>
									<th className="p-2">Pages</th>
									<th className="p-2">Size</th>
									<th className="p-2">Scan</th>
									<th className="p-2">Review</th>
									{isEnp && <th className="p-2 text-right">Action</th>}
								</tr>
							</thead>
							<tbody>
								{files.map((f, idx) => (
									<tr
										key={f.fileObjectId}
										className={`border-b last:border-0 ${f.reviewExcluded ? "bg-destructive/5 opacity-75" : ""}`}
									>
										<td className="p-2">
											<input
												type="checkbox"
												checked={selectedIds.has(f.fileObjectId)}
												onChange={() =>
													setSelectedIds(prev => {
														const next = new Set(prev)
														if (next.has(f.fileObjectId)) next.delete(f.fileObjectId)
														else next.add(f.fileObjectId)
														return next
													})
												}
											/>
										</td>
										<td className="p-2 text-muted-foreground">{idx + 1}</td>
										<td className="max-w-[240px] truncate p-2 font-medium" title={f.displayName ?? ""}>
											{f.displayName ?? "Document.pdf"}
										</td>
										<td className="p-2">
											<Badge variant="outline">{f.documentCategory}</Badge>
										</td>
										<td className="p-2">{f.pageCount}</td>
										<td className="p-2 text-muted-foreground">{formatBytesCompact(f.sizeBytes)}</td>
										<td className="p-2">
											<Badge variant="secondary">{f.scanStatus}</Badge>
										</td>
										<td className="p-2">
											{f.reviewExcluded ? (
												<span className="text-destructive">Excluded: {f.reviewExcludeReason ?? "Flagged"}</span>
											) : (
												<span className="text-emerald-700 dark:text-emerald-400">Included</span>
											)}
										</td>
										{isEnp && (
											<td className="p-2 text-right">
												<Button
													size="sm"
													variant="ghost"
													disabled={busy}
													onClick={() => void handleToggleExclude(f.fileObjectId, !f.reviewExcluded)}
												>
													{f.reviewExcluded ? "Restore" : "Exclude"}
												</Button>
											</td>
										)}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
