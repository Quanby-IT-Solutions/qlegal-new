"use client"

import * as React from "react"
import { toast } from "sonner"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { Button } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import { cn } from "@/core/lib/utils"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MEETING_DOCUMENT_HINT,
} from "@/features/appointments/lib/convert-file-to-pdf"
import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
	isDocumentInstrumentSelectionValid,
	resolveDocumentInstrumentTitle,
} from "@/features/legal-templates/lib/document-instrument-options"

import { formatBytes, MAX_DOCUMENT_FILES } from "../lib/constants"
import {
	groupUploadedDocumentsByType,
	resolveUploadedDocumentType,
} from "../lib/group-uploaded-documents-by-type"

export interface UploadedDocument {
	fileObjectId: string
	displayName: string
	sizeBytes: number
	mimeType: string
	/** DocumentInstrumentSelect value (preset title or `__other__`). */
	instrumentSelected: string
	instrumentCustomTitle: string
}

interface DocumentsUploadStepProps {
	/** When omitted, files upload to the open principal pool (no notary picked yet). */
	notaryId?: string | null
	uploaded: UploadedDocument[]
	onChange: (next: UploadedDocument[] | ((prev: UploadedDocument[]) => UploadedDocument[])) => void
	onUploadingChange?: (uploading: boolean) => void
}

interface TypeBucket {
	id: string
	instrumentSelected: string
	instrumentCustomTitle: string
}

const DRAG_FILE_MIME = "application/x-qlegal-upload-file-id"

function newBucketId(): string {
	return `bucket-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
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

function FileChip({
	document,
	onRemove,
}: {
	document: UploadedDocument
	onRemove: () => void
}) {
	return (
		<div
			draggable
			onDragStart={e => {
				e.dataTransfer.setData(DRAG_FILE_MIME, document.fileObjectId)
				e.dataTransfer.effectAllowed = "move"
			}}
			className="bg-background flex cursor-grab items-center gap-2 rounded-md border px-2.5 py-2 active:cursor-grabbing"
		>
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

function instrumentFromTitle(title: string): {
	instrumentSelected: string
	instrumentCustomTitle: string
} {
	const trimmed = title.trim()
	if (!trimmed) return { instrumentSelected: "", instrumentCustomTitle: "" }
	const preset = DOCUMENT_INSTRUMENT_OPTIONS.find(option => option.value === trimmed)
	if (preset) {
		return { instrumentSelected: preset.value, instrumentCustomTitle: "" }
	}
	return {
		instrumentSelected: DOCUMENT_INSTRUMENT_OTHER_VALUE,
		instrumentCustomTitle: trimmed,
	}
}

function DocumentTypeBucketCard({
	index,
	bucket,
	title,
	docs,
	typeReady,
	isDropActive,
	busy,
	uploadedCount,
	canRemove,
	draggingFileId,
	fileInputByBucket,
	onSetDropTarget,
	onMoveFile,
	onUploadFiles,
	onPatchBucket,
	onRemoveBucket,
	onRemoveFile,
	onDraggingFileIdChange,
}: {
	index: number
	bucket: TypeBucket
	title: string
	docs: UploadedDocument[]
	typeReady: boolean
	isDropActive: boolean
	busy: { name: string; progress: number } | null
	uploadedCount: number
	canRemove: boolean
	draggingFileId: string | null
	fileInputByBucket: React.MutableRefObject<Map<string, HTMLInputElement | null>>
	onSetDropTarget: (id: string | null) => void
	onMoveFile: (fileObjectId: string, bucket: TypeBucket) => void
	onUploadFiles: (bucket: TypeBucket, fileList: FileList | null) => Promise<void>
	onPatchBucket: (bucketId: string, patch: Partial<TypeBucket>) => void
	onRemoveBucket: (bucketId: string) => void
	onRemoveFile: (fileObjectId: string) => void
	onDraggingFileIdChange: (id: string | null) => void
}) {
	const dropHint = !typeReady
		? "Choose a document type above first"
		: isDropActive
			? `Drop files into "${title}"`
			: `Add PDFs for "${title}"`

	return (
		<section
			className={cn(
				"space-y-3 rounded-xl border p-3 transition-colors",
				isDropActive ? "border-primary bg-primary/5" : "border-border"
			)}
			onDragOver={e => {
				e.preventDefault()
				onSetDropTarget(bucket.id)
			}}
			onDragLeave={e => {
				if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
					onSetDropTarget(null)
				}
			}}
			onDrop={e => {
				e.preventDefault()
				onSetDropTarget(null)
				const movedId = e.dataTransfer.getData(DRAG_FILE_MIME)
				if (movedId) {
					onMoveFile(movedId, bucket)
					onDraggingFileIdChange(null)
					return
				}
				void onUploadFiles(bucket, e.dataTransfer.files)
			}}
		>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0 flex-1 space-y-2">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Document type {index + 1}
						{docs.length > 0 ? ` · ${docs.length} file${docs.length === 1 ? "" : "s"}` : ""}
					</p>
					<DocumentInstrumentSelect
						id={`bucket-type-${bucket.id}`}
						label="What kind of document is this?"
						selected={bucket.instrumentSelected}
						customTitle={bucket.instrumentCustomTitle}
						onSelectedChange={value =>
							onPatchBucket(bucket.id, {
								instrumentSelected: value,
								instrumentCustomTitle:
									value === DOCUMENT_INSTRUMENT_OTHER_VALUE ? bucket.instrumentCustomTitle : "",
							})
						}
						onCustomTitleChange={value =>
							onPatchBucket(bucket.id, {
								instrumentCustomTitle: value,
							})
						}
						placeholder="e.g. Affidavit of Loss"
					/>
				</div>
				{canRemove ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="text-muted-foreground shrink-0"
						onClick={() => onRemoveBucket(bucket.id)}
					>
						Remove box
					</Button>
				) : null}
			</div>

			<div
				className={cn(
					"flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors",
					typeReady
						? isDropActive
							? "border-primary bg-primary/10"
							: "border-border hover:bg-muted/20"
						: "border-muted-foreground/30 bg-muted/10"
				)}
			>
				<p className="text-sm font-medium">{dropHint}</p>
				<p className="text-muted-foreground mt-1 max-w-sm text-xs leading-relaxed">
					{typeReady
						? "Drag and drop files here, or click the button to browse. Every file in this box gets the same document type."
						: "After you pick the type, you can drag files here or click to upload from your computer."}
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="mt-3"
					disabled={Boolean(busy) || uploadedCount >= MAX_DOCUMENT_FILES}
					onClick={() => {
						if (!typeReady) {
							toast.error("Choose a document type for this box first, then upload files.")
							return
						}
						fileInputByBucket.current.get(bucket.id)?.click()
					}}
				>
					Choose files
				</Button>
				<input
					ref={el => {
						fileInputByBucket.current.set(bucket.id, el)
					}}
					type="file"
					accept={MEETING_DOCUMENT_ACCEPT}
					multiple
					className="hidden"
					onChange={e => {
						void onUploadFiles(bucket, e.target.files)
						e.target.value = ""
					}}
				/>
			</div>

			{docs.length > 0 ? (
				<div className="grid gap-2 sm:grid-cols-2">
					{docs.map(doc => (
						<div
							key={doc.fileObjectId}
							onDragStart={() => onDraggingFileIdChange(doc.fileObjectId)}
							onDragEnd={() => onDraggingFileIdChange(null)}
							className={cn(draggingFileId === doc.fileObjectId && "opacity-60")}
						>
							<FileChip document={doc} onRemove={() => onRemoveFile(doc.fileObjectId)} />
						</div>
					))}
				</div>
			) : null}
		</section>
	)
}

export function DocumentsUploadStep({
	notaryId,
	uploaded,
	onChange,
	onUploadingChange,
}: DocumentsUploadStepProps) {
	const [buckets, setBuckets] = React.useState<TypeBucket[]>(() => [
		{ id: newBucketId(), instrumentSelected: "", instrumentCustomTitle: "" },
	])
	const [busy, setBusy] = React.useState<{ name: string; progress: number } | null>(null)
	const [dropTargetId, setDropTargetId] = React.useState<string | null>(null)
	const [draggingFileId, setDraggingFileId] = React.useState<string | null>(null)
	const fileInputByBucket = React.useRef<Map<string, HTMLInputElement | null>>(new Map())

	React.useEffect(() => {
		onUploadingChange?.(busy !== null)
	}, [busy, onUploadingChange])

	/** Keep a bucket for every assigned type so groups stay editable after parent state updates. */
	React.useEffect(() => {
		const assignedTitles = [
			...new Set(
				uploaded.map(resolveUploadedDocumentType).filter((title): title is string => Boolean(title))
			),
		]
		if (assignedTitles.length === 0) return

		setBuckets(prev => {
			const existingTitles = new Set(
				prev
					.map(b =>
						resolveDocumentInstrumentTitle(b.instrumentSelected, b.instrumentCustomTitle).trim()
					)
					.filter(Boolean)
			)
			const missing = assignedTitles.filter(title => !existingTitles.has(title))
			if (missing.length === 0) return prev
			const withoutBlankStarter =
				prev.length === 1 &&
				!resolveDocumentInstrumentTitle(
					prev[0]!.instrumentSelected,
					prev[0]!.instrumentCustomTitle
				).trim()
					? []
					: prev
			return [
				...withoutBlankStarter,
				...missing.map(title => ({
					id: newBucketId(),
					...instrumentFromTitle(title),
				})),
			]
		})
	}, [uploaded])

	async function uploadFilesIntoBucket(bucket: TypeBucket, fileList: FileList | null) {
		if (!fileList || fileList.length === 0) return
		const typeReady = isDocumentInstrumentSelectionValid(
			bucket.instrumentSelected,
			bucket.instrumentCustomTitle
		)
		if (!typeReady) {
			toast.error("Choose a document type for this box first, then drop your files.")
			return
		}

		const remaining = MAX_DOCUMENT_FILES - uploaded.length
		if (remaining <= 0) {
			toast.error(`You can upload at most ${MAX_DOCUMENT_FILES} files per request.`)
			return
		}
		const files = Array.from(fileList).slice(0, remaining)

		for (const file of files) {
			const sourceName = file.name
			setBusy({ name: sourceName, progress: 5 })
			try {
				const pdf = await ensureMeetingDocumentPdf(file)
				setBusy({ name: pdf.name, progress: 15 })
				const bump = setInterval(() => {
					setBusy(prev => (prev ? { ...prev, progress: Math.min(prev.progress + 7, 85) } : null))
				}, 200)
				const { fileObjectId } = notaryId
					? await uploadDocumentReviewFile({ file: pdf, notaryId })
					: await uploadOpenDocumentFile({ file: pdf })
				clearInterval(bump)
				setBusy({ name: pdf.name, progress: 100 })
				const next: UploadedDocument = {
					fileObjectId,
					displayName: pdf.name,
					sizeBytes: pdf.size,
					mimeType: "application/pdf",
					instrumentSelected: bucket.instrumentSelected,
					instrumentCustomTitle: bucket.instrumentCustomTitle,
				}
				onChange(prev => [...prev, next])
				toast.success(
					pdf.name !== sourceName
						? `Converted ${sourceName} → PDF and added`
						: `Added ${pdf.name}`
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

	function moveFileToBucket(fileObjectId: string, bucket: TypeBucket) {
		const typeReady = isDocumentInstrumentSelectionValid(
			bucket.instrumentSelected,
			bucket.instrumentCustomTitle
		)
		if (!typeReady) {
			toast.error("Choose a document type for this box first.")
			return
		}
		onChange(prev =>
			prev.map(doc =>
				doc.fileObjectId === fileObjectId
					? {
							...doc,
							instrumentSelected: bucket.instrumentSelected,
							instrumentCustomTitle: bucket.instrumentCustomTitle,
						}
					: doc
			)
		)
	}

	function patchBucket(bucketId: string, patch: Partial<TypeBucket>) {
		const oldBucket = buckets.find(b => b.id === bucketId)
		const oldTitle = oldBucket
			? resolveDocumentInstrumentTitle(
					oldBucket.instrumentSelected,
					oldBucket.instrumentCustomTitle
				).trim()
			: ""
		const nextInstrumentSelected = patch.instrumentSelected ?? oldBucket?.instrumentSelected ?? ""
		const nextInstrumentCustomTitle =
			patch.instrumentCustomTitle !== undefined
				? patch.instrumentCustomTitle
				: (oldBucket?.instrumentCustomTitle ?? "")
		const newTitle = resolveDocumentInstrumentTitle(
			nextInstrumentSelected,
			nextInstrumentCustomTitle
		).trim()

		setBuckets(prev => prev.map(b => (b.id === bucketId ? { ...b, ...patch } : b)))

		// Must not call parent onChange inside setBuckets — that updates PrincipalUploadDocumentForm during render.
		if (oldTitle && newTitle && oldTitle !== newTitle) {
			onChange(docs =>
				docs.map(doc =>
					resolveUploadedDocumentType(doc) === oldTitle
						? {
								...doc,
								instrumentSelected: nextInstrumentSelected,
								instrumentCustomTitle: nextInstrumentCustomTitle,
							}
						: doc
				)
			)
		}
	}

	function addBucket() {
		setBuckets(prev => [
			...prev,
			{ id: newBucketId(), instrumentSelected: "", instrumentCustomTitle: "" },
		])
	}

	function removeBucket(bucketId: string) {
		const bucket = buckets.find(b => b.id === bucketId)
		if (!bucket) return
		const title = resolveDocumentInstrumentTitle(
			bucket.instrumentSelected,
			bucket.instrumentCustomTitle
		).trim()
		if (title) {
			const filesInBucket = uploaded.filter(doc => resolveUploadedDocumentType(doc) === title)
			if (filesInBucket.length > 0) {
				toast.error("Move or remove the files in this box before deleting it.")
				return
			}
		}
		setBuckets(prev => {
			const next = prev.filter(b => b.id !== bucketId)
			return next.length > 0
				? next
				: [{ id: newBucketId(), instrumentSelected: "", instrumentCustomTitle: "" }]
		})
	}

	const grouped = React.useMemo(() => groupUploadedDocumentsByType(uploaded), [uploaded])
	const unassigned = grouped.find(g => !g.documentType)?.documents ?? []
	const typedGroups = grouped.filter(g => g.documentType)

	const bucketsWithDocs = buckets.map(bucket => {
		const title = resolveDocumentInstrumentTitle(
			bucket.instrumentSelected,
			bucket.instrumentCustomTitle
		).trim()
		const docs = title
			? (typedGroups.find(g => g.documentType === title)?.documents ?? [])
			: []
		return { bucket, title, docs, typeReady: Boolean(title) }
	})

	return (
		<div className="space-y-4">
			<div className="bg-muted/30 space-y-1 rounded-lg border px-3 py-3">
				<p className="text-sm font-medium">How this works</p>
				<ol className="text-muted-foreground list-decimal space-y-0.5 pl-4 text-xs leading-relaxed">
					<li>Choose a document type for a box.</li>
					<li>Drop all matching PDFs into that box (they share the same type).</li>
					<li>Need another type? Add a new box and drop those files there.</li>
				</ol>
			</div>

			{bucketsWithDocs.map((item, index) => (
				<DocumentTypeBucketCard
					key={item.bucket.id}
					index={index}
					bucket={item.bucket}
					title={item.title}
					docs={item.docs}
					typeReady={item.typeReady}
					isDropActive={dropTargetId === item.bucket.id}
					busy={busy}
					uploadedCount={uploaded.length}
					canRemove={buckets.length > 1}
					draggingFileId={draggingFileId}
					fileInputByBucket={fileInputByBucket}
					onSetDropTarget={setDropTargetId}
					onMoveFile={moveFileToBucket}
					onUploadFiles={uploadFilesIntoBucket}
					onPatchBucket={patchBucket}
					onRemoveBucket={removeBucket}
					onRemoveFile={removeFile}
					onDraggingFileIdChange={setDraggingFileId}
				/>
			))}

			<div className="flex flex-wrap items-center justify-between gap-2">
				<Button type="button" variant="outline" size="sm" onClick={addBucket}>
					+ Add another document type
				</Button>
				<p className="text-muted-foreground text-xs">
					{MEETING_DOCUMENT_HINT} {uploaded.length}/{MAX_DOCUMENT_FILES} files
				</p>
			</div>

			{unassigned.length > 0 ? (
				<section className="space-y-2 rounded-xl border border-dashed p-3">
					<div>
						<p className="text-sm font-medium">Not in a type yet</p>
						<p className="text-muted-foreground text-xs">
							Drag each file into one of the document type boxes above.
						</p>
					</div>
					<div className="grid gap-2 sm:grid-cols-2">
						{unassigned.map(doc => (
							<FileChip
								key={doc.fileObjectId}
								document={doc}
								onRemove={() => removeFile(doc.fileObjectId)}
							/>
						))}
					</div>
				</section>
			) : null}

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
