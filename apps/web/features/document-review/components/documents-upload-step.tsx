"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import { cn } from "@/core/lib/utils"
import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { formatBytes, MAX_DOCUMENT_FILES } from "../lib/constants"

export interface UploadedDocument {
	fileObjectId: string
	displayName: string
	sizeBytes: number
	mimeType: string
}

interface DocumentsUploadStepProps {
	/** When omitted, files upload to the open principal pool (no notary picked yet). */
	notaryId?: string | null
	uploaded: UploadedDocument[]
	onChange: (next: UploadedDocument[] | ((prev: UploadedDocument[]) => UploadedDocument[])) => void
	onUploadingChange?: (uploading: boolean) => void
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

function attachedDocumentsGridClass(count: number): string {
	if (count <= 1) return "grid-cols-1"
	if (count === 2) return "grid-cols-1 sm:grid-cols-2"
	return "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
}

function AttachedDocumentItem({
	document,
	onRemove,
}: {
	document: UploadedDocument
	onRemove: () => void
}) {
	return (
		<div className="bg-muted/30 flex items-center gap-3 rounded-lg border px-3 py-2.5">
			<div className="bg-background text-destructive flex size-9 shrink-0 items-center justify-center rounded-md border shadow-sm">
				<PdfFileIcon className="size-4" />
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm leading-snug font-medium" title={document.displayName}>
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
}: DocumentsUploadStepProps) {
	const inputRef = React.useRef<HTMLInputElement | null>(null)
	const [busy, setBusy] = React.useState<{ name: string; progress: number } | null>(null)
	const [isDraggingOver, setIsDraggingOver] = React.useState(false)

	React.useEffect(() => {
		onUploadingChange?.(busy !== null)
	}, [busy, onUploadingChange])

	async function handleFiles(fileList: FileList | null) {
		if (!fileList || fileList.length === 0) return
		const remaining = MAX_DOCUMENT_FILES - uploaded.length
		if (remaining <= 0) {
			toast.error(`You can upload at most ${MAX_DOCUMENT_FILES} files per request.`)
			return
		}
		const files = Array.from(fileList).slice(0, remaining)

		for (const file of files) {
			setBusy({ name: file.name, progress: 10 })
			try {
				// Coarse progress bump while the request is in flight; the underlying fetch is a single roundtrip.
				const bump = setInterval(() => {
					setBusy(prev => (prev ? { ...prev, progress: Math.min(prev.progress + 7, 85) } : null))
				}, 200)
				const { fileObjectId } = notaryId
					? await uploadDocumentReviewFile({ file, notaryId })
					: await uploadOpenDocumentFile({ file })
				clearInterval(bump)
				setBusy({ name: file.name, progress: 100 })
				const next: UploadedDocument = {
					fileObjectId,
					displayName: file.name,
					sizeBytes: file.size,
					mimeType: file.type || "application/octet-stream",
				}
				onChange(prev => [...prev, next])
				toast.success(`Uploaded ${file.name}`)
			} catch (e) {
				const msg = e instanceof Error ? e.message : "Upload failed"
				toast.error(msg)
				break
			} finally {
				setBusy(null)
			}
		}
		if (inputRef.current) inputRef.current.value = ""
	}

	function removeFile(fileObjectId: string) {
		onChange(uploaded.filter(f => f.fileObjectId !== fileObjectId))
	}

	const hasAttachments = uploaded.length > 0

	return (
		<div className="space-y-3">
			<div
				onDragOver={e => {
					e.preventDefault()
					setIsDraggingOver(true)
				}}
				onDragLeave={() => setIsDraggingOver(false)}
				onDrop={async e => {
					e.preventDefault()
					setIsDraggingOver(false)
					await handleFiles(e.dataTransfer.files)
				}}
				className={cn(
					"relative flex flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center transition-colors",
					hasAttachments ? "p-5" : "px-6 py-10",
					isDraggingOver
						? "border-primary bg-primary/5"
						: "border-border/80 from-muted/30 to-background hover:border-primary/40 hover:bg-muted/20 bg-linear-to-b"
				)}
			>
				<div
					className={cn(
						"mb-3 flex size-12 items-center justify-center rounded-2xl border shadow-sm",
						isDraggingOver
							? "border-primary/40 bg-primary text-primary-foreground"
							: "border-primary/20 bg-primary/10 text-primary"
					)}
				>
					<PdfFileIcon className="size-5" />
				</div>
				<p className="text-foreground mb-1 text-sm font-medium">
					{hasAttachments ? "Add more PDFs" : "Drag and drop your document(s) here"}
				</p>
				<p className="text-muted-foreground mb-3 text-xs">or browse from your device</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => inputRef.current?.click()}
					disabled={Boolean(busy) || uploaded.length >= MAX_DOCUMENT_FILES}
				>
					Select files
				</Button>
				<p className="text-muted-foreground mt-3 text-xs">
					PDF only, up to 20 MB each — max {MAX_DOCUMENT_FILES} files
					{hasAttachments ? ` (${uploaded.length}/${MAX_DOCUMENT_FILES} attached)` : ""}.
				</p>
				<input
					ref={inputRef}
					type="file"
					accept="application/pdf"
					multiple
					className="hidden"
					onChange={e => void handleFiles(e.target.files)}
				/>
			</div>

			{busy ? (
				<div className="bg-muted/30 space-y-2 rounded-lg border px-3 py-2.5">
					<div className="flex items-center gap-2">
						<PdfFileIcon className="text-muted-foreground size-4" />
						<p className="min-w-0 flex-1 truncate text-xs font-medium">{busy.name}</p>
						<span className="text-muted-foreground text-xs">Uploading…</span>
					</div>
					<Progress value={busy.progress} />
				</div>
			) : null}

			{hasAttachments ? (
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Attached documents
						</p>
						<span className="text-muted-foreground text-xs">
							{uploaded.length} of {MAX_DOCUMENT_FILES}
						</span>
					</div>
					<div className={cn("grid gap-2", attachedDocumentsGridClass(uploaded.length))}>
						{uploaded.map(f => (
							<AttachedDocumentItem
								key={f.fileObjectId}
								document={f}
								onRemove={() => removeFile(f.fileObjectId)}
							/>
						))}
					</div>
				</div>
			) : null}
		</div>
	)
}
