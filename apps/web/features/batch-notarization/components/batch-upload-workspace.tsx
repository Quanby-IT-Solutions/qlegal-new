"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import {
	BATCH_DOCUMENT_CATEGORIES,
	BATCH_MAX_FILE_BYTES,
	BATCH_MAX_FILES,
	BATCH_MAX_TOTAL_BYTES,
	completeBatchUploads,
	createBatchRequest,
	formatBytesCompact,
	listBatchRequests,
	presignBatchUploads,
	suggestCategoryClient,
	uploadPresignedWithConcurrency,
	type BatchListItem,
} from "../lib/batch-api"

interface StagedBatchFile {
	localId: string
	file: File
	previewUrl: string
	filename: string
	sizeBytes: number
	category: string
	status: "ready" | "uploading" | "uploaded" | "error"
	error?: string
	fileObjectId?: string
	pageCount?: number
}

export function BatchUploadWorkspace() {
	const router = useRouter()
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const [files, setFiles] = React.useState<StagedBatchFile[]>([])
	const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
	const [activeCategory, setActiveCategory] = React.useState<string>("ALL")
	const [bulkCategory, setBulkCategory] = React.useState<string>(BATCH_DOCUMENT_CATEGORIES[0])
	const [previewFile, setPreviewFile] = React.useState<StagedBatchFile | null>(null)

	// "Apply to all" batch defaults
	const [batchTitle, setBatchTitle] = React.useState("")
	const [documentType, setDocumentType] = React.useState("Affidavit")
	const [notarizationType, setNotarizationType] = React.useState<
		"acknowledgment" | "jurat" | "oath_affirmation" | "copy_certification" | "signature_witnessing"
	>("acknowledgment")
	const [sessionMode, setSessionMode] = React.useState<"remote" | "in_person">("remote")
	const [signerName, setSignerName] = React.useState("")
	const [signerEmail, setSignerEmail] = React.useState("")
	const [note, setNote] = React.useState("")

	const [submitting, setSubmitting] = React.useState(false)
	const [uploadDone, setUploadDone] = React.useState(0)
	const [recentBatches, setRecentBatches] = React.useState<BatchListItem[]>([])
	const [loadingRecent, setLoadingRecent] = React.useState(true)

	React.useEffect(() => {
		let mounted = true
		listBatchRequests()
			.then(res => {
				if (mounted) setRecentBatches(res.batches)
			})
			.catch(() => undefined)
			.finally(() => {
				if (mounted) setLoadingRecent(false)
			})
		return () => {
			mounted = false
		}
	}, [])

	const totalBytes = React.useMemo(() => files.reduce((s, f) => s + f.sizeBytes, 0), [files])

	const categoryCounts = React.useMemo(() => {
		const counts = new Map<string, number>()
		for (const f of files) {
			counts.set(f.category, (counts.get(f.category) ?? 0) + 1)
		}
		return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
	}, [files])

	const visibleFiles = React.useMemo(
		() => (activeCategory === "ALL" ? files : files.filter(f => f.category === activeCategory)),
		[files, activeCategory]
	)

	function addFiles(incoming: FileList | File[]) {
		const list = Array.from(incoming)
		const pdfs = list.filter(
			f => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
		)
		if (pdfs.length < list.length) {
			toast.warning("Only PDF files are accepted in Enterprise Batch Upload.")
		}
		if (files.length + pdfs.length > BATCH_MAX_FILES) {
			toast.error(`Maximum ${BATCH_MAX_FILES} PDFs per batch.`)
			return
		}
		const oversized = pdfs.find(f => f.size > BATCH_MAX_FILE_BYTES)
		if (oversized) {
			toast.error(`${oversized.name} exceeds the 25 MB per-file limit.`)
			return
		}
		const nextTotal = totalBytes + pdfs.reduce((s, f) => s + f.size, 0)
		if (nextTotal > BATCH_MAX_TOTAL_BYTES) {
			toast.error("Batch total exceeds the 1 GB aggregate limit.")
			return
		}
		const staged: StagedBatchFile[] = pdfs.map(file => ({
			localId: crypto.randomUUID(),
			file,
			previewUrl: URL.createObjectURL(file),
			filename: file.name,
			sizeBytes: file.size,
			category: suggestCategoryClient(file.name),
			status: "ready",
		}))
		setFiles(prev => [...prev, ...staged])
		if (!batchTitle && staged.length > 0) {
			setBatchTitle(`Enterprise Batch — ${files.length + staged.length} documents`)
		}
	}

	function removeFile(localId: string) {
		setFiles(prev => {
			const target = prev.find(f => f.localId === localId)
			if (target) URL.revokeObjectURL(target.previewUrl)
			return prev.filter(f => f.localId !== localId)
		})
		setSelectedIds(prev => {
			const next = new Set(prev)
			next.delete(localId)
			return next
		})
	}

	function toggleSelect(localId: string) {
		setSelectedIds(prev => {
			const next = new Set(prev)
			if (next.has(localId)) next.delete(localId)
			else next.add(localId)
			return next
		})
	}

	function toggleSelectAllVisible() {
		const allSelected = visibleFiles.length > 0 && visibleFiles.every(f => selectedIds.has(f.localId))
		setSelectedIds(prev => {
			const next = new Set(prev)
			for (const f of visibleFiles) {
				if (allSelected) next.delete(f.localId)
				else next.add(f.localId)
			}
			return next
		})
	}

	function applyBulkCategory() {
		if (selectedIds.size === 0) return
		setFiles(prev =>
			prev.map(f => (selectedIds.has(f.localId) ? { ...f, category: bulkCategory } : f))
		)
		toast.success(`Updated ${selectedIds.size} document(s) to "${bulkCategory}"`)
		setSelectedIds(new Set())
	}

	async function handleSubmitBatch() {
		if (files.length === 0) {
			toast.error("Add at least 1 PDF to upload.")
			return
		}
		setSubmitting(true)
		setUploadDone(0)
		try {
			// 1. Request presigned S3 PUT URLs for all files in one API call (bypasses 60/hr limit)
			const presigned = await presignBatchUploads(
				files.map(f => ({
					filename: f.filename,
					sizeBytes: f.sizeBytes,
					contentType: "application/pdf",
				}))
			)

			// 2. Parallel direct-to-S3 upload (5 concurrent)
			setFiles(prev => prev.map(f => ({ ...f, status: "uploading" })))
			let completedCount = 0
			const uploadTasks = presigned.uploads
				.map((u, idx) => {
					const staged = files[idx]
					if (!staged || !u.putUrl) return null
					return {
						file: staged.file,
						putUrl: u.putUrl,
						contentType: u.contentType,
						onDone: () => {
							completedCount += 1
							setUploadDone(completedCount)
							setFiles(prev =>
								prev.map(item =>
									item.localId === staged.localId ? { ...item, status: "uploaded" } : item
								)
							)
						},
						onError: (msg: string) => {
							setFiles(prev =>
								prev.map(item =>
									item.localId === staged.localId
										? { ...item, status: "error", error: msg }
										: item
								)
							)
						},
					}
				})
				.filter((t): t is NonNullable<typeof t> => t !== null)

			if (uploadTasks.length > 0) {
				await uploadPresignedWithConcurrency(uploadTasks, 5)
			}

			// 3. Complete uploads on backend (extracts page count, sha256, queues ClamAV scans)
			const completed = await completeBatchUploads(
				presigned.uploads.map((u, idx) => ({
					objectId: u.objectId,
					s3Key: u.s3Key,
					filename: u.filename,
					sizeBytes: u.sizeBytes,
					category: files[idx]?.category ?? u.suggestedCategory,
				}))
			)

			// 4. Create the single Batch Request
			const detail = await createBatchRequest({
				title: batchTitle.trim() || `Enterprise Batch (${completed.registered.length} documents)`,
				note: note.trim() || undefined,
				notarizationType,
				sessionMode,
				documentType: documentType.trim() || "Notarial Document",
				parties: signerName.trim()
					? [{ name: signerName.trim(), email: signerEmail.trim() || undefined, role: "client" }]
					: [],
				files: completed.registered.map(r => ({
					fileObjectId: r.fileObjectId,
					displayName: r.filename,
					documentCategory: r.category,
					pageCount: r.pageCount,
				})),
			})

			toast.success(`Batch submitted with ${detail.summary.totalDocs} documents!`)
			router.push(`/batch-notarization/${detail.request.id}`)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to submit batch")
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">Enterprise Batch Notarization</h1>
					<p className="text-sm text-muted-foreground">
						Upload up to {BATCH_MAX_FILES} PDFs (up to 1 GB total), tag categories, and notarize in one streamlined session.
					</p>
				</div>
				<Link href="/transactions" className={buttonVariants({ variant: "outline" })}>Back to Transactions</Link>
			</div>

			{/* Step 1: Dropzone + Apply-to-All Defaults */}
			<div className="grid gap-6 lg:grid-cols-3">
				<Card className="lg:col-span-2">
					<CardHeader>
						<CardTitle>1. Batch Upload (up to 100 PDFs)</CardTitle>
						<CardDescription>
							Direct-to-S3 parallel upload — 25 MB per PDF, 1 GB batch ceiling. Categories are auto-suggested from filenames.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div
							onDragOver={e => e.preventDefault()}
							onDrop={e => {
								e.preventDefault()
								if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files)
							}}
							onClick={() => fileInputRef.current?.click()}
							className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 px-6 py-8 text-center transition hover:border-primary/60 hover:bg-muted/50"
						>
							<p className="text-sm font-medium">Drag &amp; drop up to 100 PDFs here, or click to browse</p>
							<p className="mt-1 text-xs text-muted-foreground">
								{files.length} / {BATCH_MAX_FILES} files staged · {formatBytesCompact(totalBytes)} / 1 GB
							</p>
							<input
								ref={fileInputRef}
								type="file"
								multiple
								accept="application/pdf,.pdf"
								className="hidden"
								onChange={e => {
									if (e.target.files?.length) addFiles(e.target.files)
									e.target.value = ""
								}}
							/>
						</div>

						{submitting && (
							<div className="space-y-1.5 rounded-lg border bg-muted/40 p-3">
								<div className="flex justify-between text-xs font-medium">
									<span>Uploading batch directly to storage…</span>
									<span>
										{uploadDone} / {files.length}
									</span>
								</div>
								<div className="h-2 w-full overflow-hidden rounded-full bg-muted">
									<div
										className="h-full bg-primary transition-all"
										style={{ width: `${files.length ? Math.round((uploadDone / files.length) * 100) : 0}%` }}
									/>
								</div>
							</div>
						)}

						{/* Category filter chips */}
						{files.length > 0 && (
							<div className="flex flex-wrap items-center gap-2">
								<Button
									size="sm"
									variant={activeCategory === "ALL" ? "default" : "outline"}
									onClick={() => setActiveCategory("ALL")}
								>
									All ({files.length})
								</Button>
								{categoryCounts.map(([cat, count]) => (
									<Button
										key={cat}
										size="sm"
										variant={activeCategory === cat ? "default" : "outline"}
										onClick={() => setActiveCategory(cat)}
									>
										{cat} ({count})
									</Button>
								))}
							</div>
						)}

						{/* Bulk-select category bar */}
						{selectedIds.size > 0 && (
							<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-primary/5 px-3 py-2 text-sm">
								<span className="font-medium">{selectedIds.size} selected</span>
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
									<Button size="sm" onClick={applyBulkCategory}>
										Set category
									</Button>
								</div>
							</div>
						)}

						{/* Compact Batch Table (no 100 inline previews) */}
						{visibleFiles.length > 0 && (
							<div className="max-h-[420px] overflow-auto rounded-lg border">
								<table className="w-full text-left text-xs">
									<thead className="sticky top-0 bg-muted/90 backdrop-blur">
										<tr className="border-b">
											<th className="w-8 p-2">
												<input
													type="checkbox"
													checked={visibleFiles.length > 0 && visibleFiles.every(f => selectedIds.has(f.localId))}
													onChange={toggleSelectAllVisible}
												/>
											</th>
											<th className="w-10 p-2">#</th>
											<th className="p-2">Filename</th>
											<th className="p-2">Category</th>
											<th className="p-2">Size</th>
											<th className="p-2">Status</th>
											<th className="p-2 text-right">Actions</th>
										</tr>
									</thead>
									<tbody>
										{visibleFiles.map((f, idx) => (
											<tr key={f.localId} className="border-b last:border-0 hover:bg-muted/30">
												<td className="p-2">
													<input
														type="checkbox"
														checked={selectedIds.has(f.localId)}
														onChange={() => toggleSelect(f.localId)}
													/>
												</td>
												<td className="p-2 text-muted-foreground">{idx + 1}</td>
												<td className="max-w-[220px] truncate p-2 font-medium" title={f.filename}>
													{f.filename}
												</td>
												<td className="p-2">
													<select
														value={f.category}
														onChange={e =>
															setFiles(prev =>
																prev.map(item =>
																	item.localId === f.localId ? { ...item, category: e.target.value } : item
																)
															)
														}
														className="h-7 rounded border bg-background px-1.5 text-xs"
													>
														{BATCH_DOCUMENT_CATEGORIES.map(c => (
															<option key={c} value={c}>
																{c}
															</option>
														))}
													</select>
												</td>
												<td className="p-2 text-muted-foreground">{formatBytesCompact(f.sizeBytes)}</td>
												<td className="p-2">
													<Badge variant={f.status === "error" ? "destructive" : "secondary"}>
														{f.status}
													</Badge>
												</td>
												<td className="space-x-1 p-2 text-right">
													<Button size="sm" variant="ghost" onClick={() => setPreviewFile(f)}>
														Preview
													</Button>
													<Button size="sm" variant="ghost" onClick={() => removeFile(f.localId)}>
														Remove
													</Button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</CardContent>
				</Card>

				{/* Apply to all defaults */}
				<Card>
					<CardHeader>
						<CardTitle>2. Apply to All Defaults</CardTitle>
						<CardDescription>Shared across all documents in this batch.</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						<div className="space-y-1.5">
							<Label htmlFor="batch-title">Batch Title</Label>
							<Input
								id="batch-title"
								value={batchTitle}
								onChange={e => setBatchTitle(e.target.value)}
								placeholder="e.g. Q4 Loan Affidavits (100 docs)"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="batch-doc-type">Default Document Type</Label>
							<Input
								id="batch-doc-type"
								value={documentType}
								onChange={e => setDocumentType(e.target.value)}
							/>
						</div>
						<div className="grid grid-cols-2 gap-3">
							<div className="space-y-1.5">
								<Label htmlFor="batch-act">Notarial Act</Label>
								<select
									id="batch-act"
									value={notarizationType}
									onChange={e => setNotarizationType(e.target.value as typeof notarizationType)}
									className="h-9 w-full rounded-md border bg-background px-2 text-sm"
								>
									<option value="acknowledgment">Acknowledgment</option>
									<option value="jurat">Jurat</option>
									<option value="oath_affirmation">Oath / Affirmation</option>
									<option value="signature_witnessing">Signature Witnessing</option>
								</select>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="batch-mode">Session Mode</Label>
								<select
									id="batch-mode"
									value={sessionMode}
									onChange={e => setSessionMode(e.target.value as "remote" | "in_person")}
									className="h-9 w-full rounded-md border bg-background px-2 text-sm"
								>
									<option value="remote">Remote (REN)</option>
									<option value="in_person">In-Person (IEN)</option>
								</select>
							</div>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="batch-signer">Authorized Signatory (applies to all)</Label>
							<Input
								id="batch-signer"
								value={signerName}
								onChange={e => setSignerName(e.target.value)}
								placeholder="Full name of corporate signatory"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="batch-signer-email">Signatory Email (optional)</Label>
							<Input
								id="batch-signer-email"
								type="email"
								value={signerEmail}
								onChange={e => setSignerEmail(e.target.value)}
								placeholder="signatory@company.ph"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="batch-note">Notes for ENP</Label>
							<Input
								id="batch-note"
								value={note}
								onChange={e => setNote(e.target.value)}
								placeholder="Optional billing or scheduling instructions"
							/>
						</div>
						<Button
							className="w-full"
							disabled={submitting || files.length === 0}
							onClick={() => void handleSubmitBatch()}
						>
							{submitting ? `Uploading ${uploadDone}/${files.length}…` : `Submit Batch (${files.length} PDFs)`}
						</Button>
					</CardContent>
				</Card>
			</div>

			{/* Recent Batch Requests */}
			<Card>
				<CardHeader>
					<CardTitle>Recent Batch Requests</CardTitle>
					<CardDescription>Open any batch to filter by category, review, quote, plot, sign, or download ZIP.</CardDescription>
				</CardHeader>
				<CardContent>
					{loadingRecent ? (
						<p className="text-sm text-muted-foreground">Loading batches…</p>
					) : recentBatches.length === 0 ? (
						<p className="text-sm text-muted-foreground">No batch requests yet. Drop PDFs above to start your first batch.</p>
					) : (
						<div className="divide-y rounded-lg border">
							{recentBatches.map(b => (
								<div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
									<div>
										<div className="font-medium">{b.title}</div>
										<div className="text-xs text-muted-foreground">
											{b.totalDocs} documents · {b.totalPages} pages · {b.categories.length} category(ies)
											{b.quoteFeePhp != null ? ` · Quote: ₱${b.quoteFeePhp.toLocaleString("en-PH")}` : ""}
										</div>
									</div>
									<div className="flex items-center gap-2">
										<Badge variant="secondary">{b.status}</Badge>
										<Link href={`/batch-notarization/${b.id}`} className={buttonVariants({ size: "sm" })}>Open Batch</Link>
									</div>
								</div>
							))}
						</div>
					)}
				</CardContent>
			</Card>

			{/* On-demand single-row PDF preview modal */}
			{previewFile && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
					<div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl">
						<div className="flex items-center justify-between border-b px-4 py-3">
							<div className="truncate text-sm font-medium">{previewFile.filename}</div>
							<Button size="sm" variant="outline" onClick={() => setPreviewFile(null)}>
								Close
							</Button>
						</div>
						<iframe src={previewFile.previewUrl} title={previewFile.filename} className="h-full w-full flex-1" />
					</div>
				</div>
			)}
		</div>
	)
}
