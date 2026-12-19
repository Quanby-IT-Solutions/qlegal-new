"use client"

import * as React from "react"
import Link from "next/link"
import { AlertCircleIcon, RefreshIcon, Tick02Icon, Upload04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	bytesForUploadLimitMb,
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	PRESIGNED_PDF_NOTICE,
	type DocumentUploadLimitMb,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import { cn } from "@/core/lib/utils"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT,
	meetingDocumentHintForLimitMb,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { pdfFileHasPriorSignature } from "@/features/appointments/lib/presigned-pdf"
import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"
import { notarizationRefusalMessage } from "@/features/consultation/lib/notarization-availability"

import { formatBytes } from "../lib/constants"
import { isUploadSizeLimitError } from "../lib/upload-limit-error"
import {
	CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS,
	CLIENT_JURAT_UNSIGNED_TITLE,
	JuratUnsignedReminder,
} from "./jurat-unsigned-reminder"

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
	compact?: boolean
	/** When omitted, files upload to the open principal pool (no notary picked yet). */
	notaryId?: string | null
	/** Sent with a notary upload; `notarization` has the server check the ENP first (T-007). */
	notaryUploadPurpose?: "notarization" | "consultation"
	uploaded: UploadedDocument[]
	onChange: (next: UploadedDocument[] | ((prev: UploadedDocument[]) => UploadedDocument[])) => void
	onUploadingChange?: (uploading: boolean) => void
	/** Guest landing flow — keep PDFs in memory until the user signs up. */
	guestMode?: boolean
	localUploaded?: LocalPendingDocument[]
	onLocalChange?: (
		next: LocalPendingDocument[] | ((prev: LocalPendingDocument[]) => LocalPendingDocument[])
	) => void
	/** Consultation uploads skip the total request cap (UI + client checks). */
	skipTotalUploadLimit?: boolean
	/** Override default notary/open-pool upload (e.g. secretary on-behalf). */
	uploadFile?: (file: File) => Promise<{ fileObjectId: string }>
	/** Aggregate limit for this request (25 MB included, 50 MB adds 1 Qredit to the ENP's quote). */
	uploadLimitMb?: DocumentUploadLimitMb
	onUploadLimitChange?: (limitMb: DocumentUploadLimitMb) => void
	/** Show the 25 MB / 50 MB choice (authenticated flow). */
	allowUploadLimitChoice?: boolean
	/** Any document type and notarial act may be uploaded already signed. */
	showJuratUploadNotice?: boolean
	/**
	 * Create transaction page: below `md` the file list lives in a bottom sheet, so hide the
	 * inline file rows and the size hint, and show the upload limit as one compact row.
	 */
	mobileFileSheet?: boolean
	/** Optional pre-generated File (e.g. from /templates) to auto-attach on mount. */
	initialFile?: File | null
	/**
	 * Notarial requests (Certified True Copy, inspection, reproduction): remind the client
	 * to upload the already-notarized document before filling the request form.
	 */
}

const NEAR_UPLOAD_LIMIT_RATIO = 0.85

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
					strokeLinejoin="round"
					className="size-4"
					aria-hidden
				>
					<path d="M18 6 6 18M6 6l12 12" />
				</svg>
			</Button>
		</div>
	)
}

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
					strokeLinejoin="round"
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
	compact = false,
	notaryId,
	notaryUploadPurpose,
	uploaded,
	onChange,
	onUploadingChange,
	guestMode = false,
	localUploaded = [],
	onLocalChange,
	skipTotalUploadLimit = false,
	uploadFile,
	uploadLimitMb = DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	onUploadLimitChange,
	allowUploadLimitChoice = false,
	showJuratUploadNotice = false,
	mobileFileSheet = false,
	initialFile = null,
}: DocumentsUploadStepProps) {
	const [busy, setBusy] = React.useState<{ name: string; progress: number } | null>(null)
	const [dropActive, setDropActive] = React.useState(false)
	/** Mobile only: the file that failed, so its row can offer Retry. */
	const [failed, setFailed] = React.useState<{ file: File; message: string } | null>(null)
	const fileInputRef = React.useRef<HTMLInputElement | null>(null)
	const consumedInitialFileRef = React.useRef<File | null>(null)

	const maxBytes = bytesForUploadLimitMb(uploadLimitMb)
	const showLimitChoice =
		allowUploadLimitChoice && !guestMode && !skipTotalUploadLimit && Boolean(onUploadLimitChange)
	const canUpgrade = showLimitChoice && uploadLimitMb < DOCUMENT_UPLOAD_LIMIT_MAX_MB

	const activeUploaded = guestMode ? localUploaded : uploaded
	const totalBytes = activeUploaded.reduce((sum, doc) => sum + doc.sizeBytes, 0)
	const uploadUsageRatio = skipTotalUploadLimit ? 0 : totalBytes / maxBytes
	const uploadUsagePercent = Math.min(100, uploadUsageRatio * 100)
	const nearUploadLimit = !skipTotalUploadLimit && uploadUsageRatio >= NEAR_UPLOAD_LIMIT_RATIO
	const atUploadLimit = !skipTotalUploadLimit && totalBytes >= maxBytes
	const uploadRoomBytes = skipTotalUploadLimit
		? Number.POSITIVE_INFINITY
		: Math.max(0, maxBytes - totalBytes)

	React.useEffect(() => {
		onUploadingChange?.(busy !== null)
	}, [busy, onUploadingChange])

	React.useEffect(() => {
		if (!initialFile || consumedInitialFileRef.current === initialFile) return
		consumedInitialFileRef.current = initialFile
		void uploadFiles([initialFile])
		// eslint-disable-next-line react-hooks/exhaustive-deps -- run once per handed-off file
	}, [initialFile])

	function promptLimitReached(message: string) {
		if (canUpgrade) {
			toast.error(`${message} Choose ${DOCUMENT_UPLOAD_LIMIT_MAX_MB} MB to add more files.`)
			return
		}
		if (guestMode) {
			toast.error(`${message} Sign up to choose a higher limit on this request.`)
			return
		}
		toast.error(message)
	}

	function selectUploadLimit(next: DocumentUploadLimitMb) {
		if (next === uploadLimitMb) return
		if (totalBytes > bytesForUploadLimitMb(next)) {
			toast.error(
				`Your files total ${formatBytes(totalBytes)}. Remove some before switching to ${next} MB.`
			)
			return
		}
		onUploadLimitChange?.(next)
	}

	async function uploadFiles(fileList: ArrayLike<File> | null) {
		if (!fileList || fileList.length === 0) return
		setFailed(null)

		if (!skipTotalUploadLimit && uploadRoomBytes <= 0) {
			promptLimitReached(`Total upload size cannot exceed ${formatBytes(maxBytes)}.`)
			return
		}
		const files = Array.from(fileList)
		let runningTotalBytes = totalBytes

		for (const file of files) {
			if (!skipTotalUploadLimit && runningTotalBytes >= maxBytes) {
				promptLimitReached(`Total upload size cannot exceed ${formatBytes(maxBytes)}.`)
				break
			}
			const sourceName = file.name
			const sourceSize = file.size
			setBusy({ name: sourceName, progress: 5 })
			try {
				const pdf = await ensureMeetingDocumentPdf(file, maxBytes)
				if (!skipTotalUploadLimit) {
					const remainingBytes = maxBytes - runningTotalBytes
					if (pdf.size > remainingBytes) {
						throw new Error(
							`Adding ${pdf.name} would exceed the ${formatBytes(maxBytes)} total limit.`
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
							? await uploadDocumentReviewFile({
									file: pdf,
									notaryId,
									purpose: notaryUploadPurpose,
								})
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
				const savedRatio = sourceSize > 0 ? (sourceSize - pdf.size) / sourceSize : 0
				if (savedRatio >= 0.05 && pdf.size < sourceSize) {
					toast.success(
						`AI Compression Agent optimized ${pdf.name}: ${formatBytes(sourceSize)} → ${formatBytes(pdf.size)}`
					)
				} else {
					toast.success(
						pdf.name !== sourceName
							? `Converted ${sourceName} → PDF and added`
							: `Added ${pdf.name}`
					)
				}
				if (await pdfFileHasPriorSignature(pdf)) toast.info(PRESIGNED_PDF_NOTICE)
			} catch (e) {
				const msg = e instanceof Error ? e.message : "Upload failed"
				if (!isUploadSizeLimitError(msg)) setFailed({ file, message: msg })
				if (!skipTotalUploadLimit && isUploadSizeLimitError(msg) && canUpgrade) {
					promptLimitReached(msg)
				} else {
					toast.error(notarizationRefusalMessage(msg))
				}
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
			{showJuratUploadNotice ? (
				<JuratUnsignedReminder title={CLIENT_JURAT_UNSIGNED_TITLE}>
					{CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS}
				</JuratUnsignedReminder>
			) : null}
			<section
				data-guide-field="files"
				className={cn(
					"flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
					"max-md:border-primary/40 max-md:bg-primary/5 max-md:rounded-2xl max-md:py-10",
					dropActive ? "border-primary bg-primary/5" : "border-border hover:bg-muted/20"
				)}
				onClick={event => {
					// Phones: the whole dashed area is the tap target, not just the small button.
					if (window.innerWidth >= 768 || busy || atUploadLimit) return
					if ((event.target as HTMLElement).closest("button, input")) return
					fileInputRef.current?.click()
				}}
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
				<span
					className="bg-background text-primary border-primary/30 mb-3 hidden size-14 items-center justify-center rounded-full border max-md:flex"
					aria-hidden
				>
					<HugeiconsIcon icon={Upload04Icon} className="size-6" />
				</span>
				<p className="text-base font-semibold md:hidden">Tap to choose a file</p>
				<p className="text-sm font-medium max-md:hidden">
					{dropActive
						? "Drop files here"
						: compact
							? "Drop files here or choose files"
							: "Drag and drop PDF, Word, or image files here"}
				</p>
				<p className="text-muted-foreground mt-1 max-w-sm text-xs leading-relaxed">
					{compact
						? "PDF, Word or images"
						: "Or choose files from your device. Your notary will classify each document when they review your upload."}
				</p>
				<div className="mt-3 flex flex-wrap items-center justify-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={Boolean(busy) || atUploadLimit}
						onClick={() => fileInputRef.current?.click()}
					>
						Choose files
					</Button>
				</div>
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
				<div className={cn("grid gap-2 sm:grid-cols-2", mobileFileSheet && "max-md:hidden")}>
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

			{showLimitChoice ? (
				<div className="space-y-2" data-guide-field="limit">
					<p className="text-xs font-medium">Upload limit for this request</p>
					<div
						role="radiogroup"
						aria-label="Upload limit"
						className={cn("grid gap-2 sm:grid-cols-2", mobileFileSheet && "grid-cols-2")}
					>
						{([DOCUMENT_UPLOAD_LIMIT_BASE_MB, DOCUMENT_UPLOAD_LIMIT_MAX_MB] as const).map(mb => {
							const selected = uploadLimitMb === mb
							return (
								<button
									key={mb}
									type="button"
									role="radio"
									aria-checked={selected}
									disabled={Boolean(busy)}
									onClick={() => selectUploadLimit(mb)}
									className={cn(
										"rounded-lg border px-3 py-2.5 text-left transition-colors",
										selected
											? "border-primary bg-primary/5 ring-primary/30 ring-1"
											: "border-border hover:bg-muted/30",
										mobileFileSheet && "max-md:flex max-md:items-center max-md:gap-2.5"
									)}
								>
									{mobileFileSheet ? (
										<span
											aria-hidden="true"
											className={cn(
												"text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] md:hidden",
												selected ? "border-primary bg-primary" : "border-muted-foreground"
											)}
										>
											{selected ? (
												<HugeiconsIcon icon={Tick02Icon} strokeWidth={3} className="size-3" />
											) : null}
										</span>
									) : null}
									<span className="min-w-0">
										<span className="block text-sm font-medium">{mb} MB</span>
										<span className="text-muted-foreground block text-xs">
											{mb === DOCUMENT_UPLOAD_LIMIT_MAX_MB ? (
												mobileFileSheet ? (
													<>
														<span className="md:hidden">Adds 1 Qredit</span>
														<span className="max-md:hidden">
															Upgrade to 50 MB to add more files.
														</span>
													</>
												) : (
													"Upgrade to 50 MB to add more files."
												)
											) : (
												"Included"
											)}
										</span>
									</span>
								</button>
							)
						})}
					</div>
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
							{formatBytes(totalBytes)} / {formatBytes(maxBytes)}
						</span>
					</div>
					<div
						className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
						role="progressbar"
						aria-valuemin={0}
						aria-valuemax={maxBytes}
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
								? canUpgrade
									? `Upload limit reached (${uploadLimitMb} MB). Choose ${DOCUMENT_UPLOAD_LIMIT_MAX_MB} MB to add more files.`
									: guestMode
										? `Upload limit reached (${uploadLimitMb} MB). `
										: `Upload limit reached (${uploadLimitMb} MB). Remove a file before adding another.`
								: `You're close to the ${uploadLimitMb} MB upload limit.`}
							{atUploadLimit && guestMode ? (
								<Link href="/register" className="underline underline-offset-2">
									Sign up to choose a higher limit
								</Link>
							) : null}
						</p>
					) : null}
					<p className={cn("text-muted-foreground text-xs", mobileFileSheet && "max-md:hidden")}>
						{compact
							? `Up to ${uploadLimitMb} MB total. Word and images convert to PDF.`
							: meetingDocumentHintForLimitMb(uploadLimitMb)}
						{activeUploaded.length > 0
							? ` ${activeUploaded.length} file${activeUploaded.length === 1 ? "" : "s"} added.`
							: null}
					</p>
				</div>
			)}

			{busy ? (
				<div className="bg-muted/30 max-md:bg-card space-y-2 rounded-lg border px-3 py-2.5 max-md:rounded-xl max-md:py-3">
					<div className="flex items-center gap-2">
						<PdfFileIcon className="text-muted-foreground size-4" />
						<p className="min-w-0 flex-1 truncate text-xs font-medium">{busy.name}</p>
						<span className="text-muted-foreground text-xs">
							{busy.progress < 15 ? "Converting…" : "Uploading…"}
						</span>
						<span className="text-primary text-xs font-semibold tabular-nums md:hidden">
							{Math.round(busy.progress)}%
						</span>
					</div>
					<Progress value={busy.progress} />
				</div>
			) : null}

			{failed && !busy ? (
				<div
					role="alert"
					className="border-destructive/30 bg-destructive/5 flex items-center gap-3 rounded-xl border px-3 py-3 md:hidden"
				>
					<span
						className="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-lg"
						aria-hidden
					>
						<HugeiconsIcon icon={AlertCircleIcon} className="size-5" />
					</span>
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-semibold" title={failed.file.name}>
							{failed.file.name}
						</p>
						<p className="text-destructive text-xs font-medium">
							Upload failed ·{" "}
							<button
								type="button"
								className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
								onClick={() => void uploadFiles([failed.file])}
							>
								<HugeiconsIcon icon={RefreshIcon} className="size-3.5" aria-hidden />
								Retry
							</button>
						</p>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						className="text-muted-foreground shrink-0"
						aria-label={`Dismiss failed upload of ${failed.file.name}`}
						onClick={() => setFailed(null)}
					>
						<span aria-hidden>×</span>
					</Button>
				</div>
			) : null}
		</div>
	)
}
