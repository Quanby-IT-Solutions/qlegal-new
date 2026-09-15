"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import { cn } from "@/core/lib/utils"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT,
	MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT,
	MEETING_DOCUMENT_MAX_BYTES,
} from "@/features/appointments/lib/convert-file-to-pdf"
import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { formatBytes } from "../lib/constants"

export interface UploadedDocument {
	fileObjectId: string
	displayName: string
	sizeBytes: number
	mimeType: string
}

export interface LocalPendingDocument {
	localId: string
	displayName: string
	sizeBytes: number
	mimeType: string
	file: File
}

interface DocumentsUploadStepProps {
	/** When omitted, files upload to the open principal pool (no notary picked yet). */
	notaryId?: string | null
	uploaded: UploadedDocument[]
	onChange: (next: UploadedDocument[] | ((prev: UploadedDocument[]) => UploadedDocument[])) => void
	onUploadingChange?: (uploading: boolean) => void
	/** Guest landing flow — keep PDFs in memory until the user signs up. */
	guestMode?: boolean
	localUploaded?: LocalPendingDocument[]
	onLocalChange?: (
		next: LocalPendingDocument[] | ((prev: LocalPendingDocument[]) => LocalPendingDocument[])
	) => void
	/** Consultation uploads skip the 25MB total request cap (UI + client checks). */
	skipTotalUploadLimit?: boolean
	/** Override default notary/open-pool upload (e.g. secretary on-behalf). */
	uploadFile?: (file: File) => Promise<{ fileObjectId: string }>
}

function PdfFileIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={cn("size-5 shrink-0", className)}
			aria-hidden
		>
			<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
			<polyline points="14 2 14 8 20 8" />
			<path d="M9 13h6M9 17h4" />
		</svg>
	)
}

function FileChip({ document, onRemove }: { document: UploadedDocument; onRemove: () => void }) {
	return (
		<div className="bg-background flex items-center gap-2 rounded-md border px-2.5 py-2">
			<div className="text-destructive flex size-8 shrink-0 items-center justify-center rounded border">
				<PdfFileIcon className="size-3.5" />
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium" title={document.displayName}>
					{document.displayName}
				</p>
				<p className="text-muted-foreground text-xs">{formatBytes(document.sizeBytes)}</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground hover:text-destructive shrink-0"
				onClick={onRemove}
				aria-label={`Remove ${document.displayName}`}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
					className="size-4"
					aria-hidden
				>
					<path d="M18 6 6 18M6 6l12 12" />
				</svg>
			</Button>
		</div>
	)
}

const NEAR_UPLOAD_LIMIT_RATIO = 0.8

function LocalFileChip({
	document,
	onRemove,
}: {
	document: LocalPendingDocument
	onRemove: () => void
}) {
	return (
		<div className="bg-background flex items-center gap-2 rounded-md border px-2.5 py-2">
			<div className="text-destructive flex size-8 shrink-0 items-center justify-center rounded border">
				<PdfFileIcon className="size-3.5" />
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium" title={document.displayName}>
					{document.displayName}
				</p>
				<p className="text-muted-foreground text-xs">{formatBytes(document.sizeBytes)}</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				className="text-muted-foreground hover:text-destructive shrink-0"
				onClick={onRemove}
				aria-label={`Remove ${document.displayName}`}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
					className="size-4"
					aria-hidden
				>
					<path d="M18 6 6 18M6 6l12 12" />
				</svg>
			</Button>
		</div>
	)
}

export function DocumentsUploadStep({
	notaryId,
	uploaded,
	onChange,
	onUploadingChange,
	guestMode = false,
	localUploaded = [],
	onLocalChange,
	skipTotalUploadLimit = false,
	uploadFile,
}: DocumentsUploadStepProps) {
	const [busy, setBusy] = React.useState<{ name: string; progress: number } | null>(null)
	const [dropActive, setDropActive] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)

	const activeUploaded = guestMode ? localUploaded : uploaded
	const totalBytes = activeUploaded.reduce((sum, doc) => sum + doc.sizeBytes, 0)
	const uploadUsageRatio = skipTotalUploadLimit ? 0 : totalBytes / MEETING_DOCUMENT_MAX_BYTES
	const uploadUsagePercent = Math.min(100, uploadUsageRatio * 100)
	const nearUploadLimit = !skipTotalUploadLimit && uploadUsageRatio >= NEAR_UPLOAD_LIMIT_RATIO
	const atUploadLimit = !skipTotalUploadLimit && totalBytes >= MEETING_DOCUMENT_MAX_BYTES
	const uploadRoomBytes = skipTotalUploadLimit
		? Number.POSITIVE_INFINITY
		: Math.max(0, MEETING_DOCUMENT_MAX_BYTES - totalBytes)

	React.useEffect(() => {
		onUploadingChange?.(busy !== null)
	}, [busy, onUploadingChange])

	async function uploadFiles(fileList: FileList | null) {
		if (!fileList || fileList.length === 0) return

		if (!skipTotalUploadLimit && uploadRoomBytes <= 0) {
			toast.error(
				`Total upload size cannot exceed ${formatBytes(MEETING_DOCUMENT_MAX_BYTES)}. Remove a file to add another.`
			)
			return
		}
		const files = Array.from(fileList)
		let runningTotalBytes = totalBytes

		for (const file of files) {
			if (!skipTotalUploadLimit && runningTotalBytes >= MEETING_DOCUMENT_MAX_BYTES) {
				toast.error(
					`Total upload size cannot exceed ${formatBytes(MEETING_DOCUMENT_MAX_BYTES)}. Remove a file to add another.`
				)
				break
			}
			const sourceName = file.name
			setBusy({ name: sourceName, progress: 5 })
			try {
				const pdf = await ensureMeetingDocumentPdf(file)
				if (!skipTotalUploadLimit) {
					const remainingBytes = MEETING_DOCUMENT_MAX_BYTES - runningTotalBytes
					if (pdf.size > remainingBytes) {
						throw new Error(
							`Adding ${pdf.name} would exceed the ${formatBytes(MEETING_DOCUMENT_MAX_BYTES)} total limit.`
						)
					}
				}
				setBusy({ name: pdf.name, progress: 15 })
				let bump: ReturnType<typeof setInterval> | null = null
				if (!guestMode) {
					bump = setInterval(() => {
						setBusy(prev => (prev ? { ...prev, progress: Math.min(prev.progress + 7, 85) } : null))
					}, 200)
				}
				if (guestMode) {
					if (!onLocalChange) throw new Error("Guest upload handler is unavailable.")
					setBusy({ name: pdf.name, progress: 100 })
					onLocalChange(prev => [
						...prev,
						{
							localId: crypto.randomUUID(),
							displayName: pdf.name,
							sizeBytes: pdf.size,
							mimeType: "application/pdf",
							file: pdf,
						},
					])
				} else {
					const { fileObjectId } = uploadFile
						? await uploadFile(pdf)
						: notaryId
							? await uploadDocumentReviewFile({ file: pdf, notaryId })
							: await uploadOpenDocumentFile({ file: pdf })
					setBusy({ name: pdf.name, progress: 100 })
					onChange(prev => [
						...prev,
						{
							fileObjectId,
							displayName: pdf.name,
							sizeBytes: pdf.size,
							mimeType: "application/pdf",
						},
					])
				}
				if (bump) clearInterval(bump)
				runningTotalBytes += pdf.size
				toast.success(
					pdf.name !== sourceName ? `Converted ${sourceName} → PDF and added` : `Added ${pdf.name}`
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : "Upload failed"
				toast.error(msg)
				break
			} finally {
				setBusy(null)
			}
		}
	}

	function removeFile(fileObjectId: string) {
		onChange(uploaded.filter(f => f.fileObjectId !== fileObjectId))
	}

	function removeLocalFile(localId: string) {
		onLocalChange?.(localUploaded.filter(f => f.localId !== localId))
	}

	return (
		<div className="space-y-4">
			<section
				className={cn(
					"flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
					dropActive ? "border-primary bg-primary/5" : "border-border hover:bg-muted/20"
				)}
				onDragOver={e => {
					e.preventDefault()
					setDropActive(true)
				}}
				onDragLeave={e => {
					if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
						setDropActive(false)
					}
				}}
				onDrop={e => {
					e.preventDefault()
					setDropActive(false)
					void uploadFiles(e.dataTransfer.files)
				}}
			>
				<p className="text-sm font-medium">
					{dropActive ? "Drop files here" : "Drag and drop PDF files here"}
				</p>
				<p className="text-muted-foreground mt-1 max-w-sm text-xs leading-relaxed">
					Or choose files from your device. Your notary will classify each document when they review
					your upload.
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="mt-3"
					disabled={Boolean(busy) || atUploadLimit}
					onClick={() => fileInputRef.current?.click()}
				>
					Choose files
				</Button>
				<input
					ref={fileInputRef}
					type="file"
					accept={MEETING_DOCUMENT_ACCEPT}
					multiple
					className="hidden"
					onChange={e => {
						void uploadFiles(e.target.files)
						e.target.value = ""
					}}
				/>
			</section>

			{activeUploaded.length > 0 ? (
				<div className="grid gap-2 sm:grid-cols-2">
					{guestMode
						? localUploaded.map(doc => (
								<LocalFileChip
									key={doc.localId}
									document={doc}
									onRemove={() => removeLocalFile(doc.localId)}
								/>
							))
						: uploaded.map(doc => (
								<FileChip
									key={doc.fileObjectId}
									document={doc}
									onRemove={() => removeFile(doc.fileObjectId)}
								/>
							))}
				</div>
			) : null}

			{skipTotalUploadLimit ? (
				<p className="text-muted-foreground text-xs">
					{MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT}
					{activeUploaded.length > 0
						? ` ${activeUploaded.length} file${activeUploaded.length === 1 ? "" : "s"} added.`
						: null}
				</p>
			) : (
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-3 text-xs">
						<span className="text-muted-foreground">Total upload size</span>
						<span
							className={cn(
								"font-medium tabular-nums",
								atUploadLimit && "text-destructive",
								nearUploadLimit && !atUploadLimit && "text-amber-600 dark:text-amber-500"
							)}
						>
							{formatBytes(totalBytes)} / {formatBytes(MEETING_DOCUMENT_MAX_BYTES)}
						</span>
					</div>
					<div
						className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
						role="progressbar"
						aria-valuemin={0}
						aria-valuemax={MEETING_DOCUMENT_MAX_BYTES}
						aria-valuenow={totalBytes}
						aria-label="Total upload size used"
					>
						<div
							className={cn(
								"h-full rounded-full transition-all duration-300",
								atUploadLimit ? "bg-destructive" : nearUploadLimit ? "bg-amber-500" : "bg-primary"
							)}
							style={{ width: `${uploadUsagePercent}%` }}
						/>
					</div>
					{nearUploadLimit ? (
						<p
							className={cn(
								"text-xs leading-relaxed",
								atUploadLimit
									? "text-destructive font-medium"
									: "text-amber-700 dark:text-amber-500"
							)}
						>
							{atUploadLimit
								? "Upload limit reached. Remove a file before adding another."
								: "You're close to the 25MB upload limit."}
						</p>
					) : null}
					<p className="text-muted-foreground text-xs">
						{MEETING_DOCUMENT_HINT}
						{activeUploaded.length > 0
							? ` ${activeUploaded.length} file${activeUploaded.length === 1 ? "" : "s"} added.`
							: null}
					</p>
				</div>
			)}

			{busy ? (
				<div className="bg-muted/30 space-y-2 rounded-lg border px-3 py-2.5">
					<div className="flex items-center gap-2">
						<PdfFileIcon className="text-muted-foreground size-4" />
						<p className="min-w-0 flex-1 truncate text-xs font-medium">{busy.name}</p>
						<span className="text-muted-foreground text-xs">
							{busy.progress < 15 ? "Converting…" : "Uploading…"}
						</span>
					</div>
					<Progress value={busy.progress} />
				</div>
			) : null}
		</div>
	)
}
