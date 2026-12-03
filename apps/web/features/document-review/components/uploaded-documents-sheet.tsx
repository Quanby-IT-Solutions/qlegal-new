"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowUp01Icon,
	Cancel01Icon,
	EyeIcon,
	File01Icon,
	LinkSquare02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { ScrollablePdfPreview } from "@/core/components/scrollable-pdf-preview"
import { Button } from "@/core/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"

import { formatBytes } from "../lib/constants"
import { fetchReviewFileBlob } from "../lib/review-file-actions"
import { quoteDocumentPositionLabel } from "../lib/send-quote-document-pages"
import type { UploadedDocument } from "./documents-upload-step"

/** Pointer travel on the drag handle that counts as a swipe rather than a tap. */
const SHEET_DRAG_THRESHOLD_PX = 24

/**
 * Room under the last row for the floating full-width Next button: its 3rem height,
 * a 0.75rem gap, and the action row's bottom inset (1rem or the device safe area).
 */
const FLOATING_NEXT_CLEARANCE = "pb-[calc(3.75rem+max(1rem,env(safe-area-inset-bottom)))]"
const FLOATING_NEXT_SPACER = "h-[calc(3.75rem+max(1rem,env(safe-area-inset-bottom)))]"

function documentCountLabel(count: number) {
	return `${count} document${count === 1 ? "" : "s"}`
}

/**
 * Mobile bottom sheet for the create transaction page: the uploaded files live here
 * instead of inline. Collapsed shows the first file; expanded lists every file with
 * preview and remove. No backdrop, so the page behind stays usable.
 */
export function UploadedDocumentsSheet({
	documents,
	onRemove,
	loadFile = fetchReviewFileBlob,
	className,
}: {
	documents: UploadedDocument[]
	/** Omit to list the files without a remove button (e.g. on the details step). */
	onRemove?: (fileObjectId: string) => void
	loadFile?: (id: string) => Promise<Blob>
	className?: string
}) {
	const [expanded, setExpanded] = React.useState(false)
	const [previewIndex, setPreviewIndex] = React.useState<number | null>(null)
	const dragStartY = React.useRef<number | null>(null)
	const listId = React.useId()
	const first = documents[0]
	if (!first) return null
	return (
		<>
			<section
				aria-label="Uploaded documents"
				data-state={expanded ? "expanded" : "collapsed"}
				className={cn(
					"bg-card text-card-foreground fixed inset-x-0 bottom-0 z-30 flex max-h-[min(70dvh,calc(100dvh-7rem))] flex-col rounded-t-3xl border-t shadow-[0_-8px_28px_-12px_rgb(0_0_0/0.18)]",
					className
				)}
			>
				<button
					type="button"
					tabIndex={-1}
					aria-hidden="true"
					className="flex h-6 w-full shrink-0 cursor-grab touch-none items-center justify-center pt-2"
					onPointerDown={event => {
						dragStartY.current = event.clientY
						event.currentTarget.setPointerCapture?.(event.pointerId)
					}}
					onPointerUp={event => {
						const start = dragStartY.current
						dragStartY.current = null
						if (start === null) return
						const travel = event.clientY - start
						if (travel <= -SHEET_DRAG_THRESHOLD_PX) setExpanded(true)
						else if (travel >= SHEET_DRAG_THRESHOLD_PX) setExpanded(false)
						else setExpanded(value => !value)
					}}
					onPointerCancel={() => {
						dragStartY.current = null
					}}
				>
					<span className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
				</button>
				<button
					type="button"
					aria-expanded={expanded}
					aria-controls={listId}
					onClick={() => setExpanded(value => !value)}
					className="focus-visible:ring-ring flex min-h-16 w-full shrink-0 items-center gap-3 px-4 pt-1.5 pb-2 text-left outline-none focus-visible:ring-2"
				>
					<span className="bg-background text-destructive flex size-11 shrink-0 items-center justify-center rounded-xl border">
						<HugeiconsIcon icon={File01Icon} className="size-5" aria-hidden />
					</span>
					<span className="min-w-0 flex-1">
						<span
							className="block truncate text-base font-semibold"
							title={expanded ? undefined : first.displayName}
						>
							{expanded ? "Uploaded documents" : first.displayName}
						</span>
						<span className="text-muted-foreground mt-0.5 block text-xs">
							{documentCountLabel(documents.length)}
						</span>
					</span>
					<span className="text-muted-foreground flex size-11 shrink-0 items-center justify-center">
						<HugeiconsIcon
							icon={expanded ? ArrowDown01Icon : ArrowUp01Icon}
							className="size-5"
							aria-hidden
						/>
						<span className="sr-only">{expanded ? "Collapse" : "Expand"}</span>
					</span>
				</button>
				<div
					id={listId}
					hidden={!expanded}
					data-testid="uploaded-documents-sheet-list"
					className={cn(
						"min-h-0 flex-1 overflow-y-auto overscroll-contain px-4",
						FLOATING_NEXT_CLEARANCE
					)}
				>
					<ul className="space-y-3">
						{documents.map((doc, index) => (
							<li
								key={doc.fileObjectId}
								className="bg-background flex min-h-15 items-center gap-2.5 rounded-xl border py-1.5 pr-1 pl-2.5"
							>
								<span className="text-destructive flex size-11 shrink-0 items-center justify-center rounded-lg border">
									<HugeiconsIcon icon={File01Icon} className="size-5" aria-hidden />
								</span>
								<span className="min-w-0 flex-1">
									<span className="block truncate text-sm font-medium" title={doc.displayName}>
										{doc.displayName}
									</span>
									<span className="text-muted-foreground block text-xs">
										{formatBytes(doc.sizeBytes)}
									</span>
								</span>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="text-muted-foreground size-11 shrink-0"
									aria-label={`Preview ${doc.displayName}`}
									onClick={() => setPreviewIndex(index)}
								>
									<HugeiconsIcon icon={EyeIcon} className="size-5" aria-hidden />
								</Button>
								{onRemove ? (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="text-muted-foreground hover:text-destructive size-11 shrink-0"
										aria-label={`Remove ${doc.displayName}`}
										onClick={() => onRemove(doc.fileObjectId)}
									>
										<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
									</Button>
								) : null}
							</li>
						))}
					</ul>
				</div>
				{expanded ? null : (
					<div aria-hidden="true" className={cn("shrink-0", FLOATING_NEXT_SPACER)} />
				)}
			</section>
			<UploadedDocumentPreviewSheet
				documents={documents}
				index={previewIndex}
				onIndexChange={setPreviewIndex}
				loadFile={loadFile}
			/>
		</>
	)
}

/** Full-screen preview of one uploaded file, with Previous / Next between files. */
export function UploadedDocumentPreviewSheet({
	documents,
	index,
	onIndexChange,
	loadFile = fetchReviewFileBlob,
}: {
	documents: UploadedDocument[]
	index: number | null
	onIndexChange: (index: number | null) => void
	loadFile?: (id: string) => Promise<Blob>
}) {
	const open = index !== null && documents.length > 0
	const safeIndex = open ? Math.min(Math.max(index, 0), documents.length - 1) : 0
	const selected = open ? documents[safeIndex] : undefined
	const selectedId = selected?.fileObjectId
	const [preview, setPreview] = React.useState<{ id: string; url: string } | null>(null)
	const [error, setError] = React.useState("")
	const [retry, setRetry] = React.useState(0)
	React.useEffect(() => {
		let active = true
		let url: string | undefined
		setError("")
		setPreview(null)
		if (selectedId)
			void loadFile(selectedId)
				.then(blob => {
					if (!active) return
					url = URL.createObjectURL(blob)
					setPreview({ id: selectedId, url })
				})
				.catch(() => {
					if (active)
						setError("Could not load the document preview. Your uploaded file is still attached.")
				})
		return () => {
			active = false
			if (url) URL.revokeObjectURL(url)
		}
	}, [selectedId, retry, loadFile])
	const url = preview && preview.id === selectedId ? preview.url : undefined
	const position = quoteDocumentPositionLabel(safeIndex, documents.length)
	return (
		<Sheet
			open={open}
			onOpenChange={value => {
				if (!value) onIndexChange(null)
			}}
		>
			<SheetContent
				side="bottom"
				showCloseButton={false}
				className="bg-card text-card-foreground gap-0 border-t-0 p-0 data-[side=bottom]:h-dvh"
			>
				<div className="flex min-h-15 shrink-0 items-center gap-0.5 border-b px-1.5">
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-11 shrink-0"
						aria-label="Close preview"
						onClick={() => onIndexChange(null)}
					>
						<HugeiconsIcon icon={Cancel01Icon} className="size-5" aria-hidden />
					</Button>
					<div className="min-w-0 flex-1 px-1">
						<SheetTitle className="truncate text-sm font-semibold">
							{selected?.displayName ?? "Document preview"}
						</SheetTitle>
						<SheetDescription className="text-xs">
							{selected ? `${position} · ${formatBytes(selected.sizeBytes)}` : position}
						</SheetDescription>
					</div>
					{url ? (
						<a
							href={url}
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Open PDF in a new tab"
							className="hover:bg-muted flex size-11 shrink-0 items-center justify-center rounded-md"
						>
							<HugeiconsIcon icon={LinkSquare02Icon} className="size-5" aria-hidden />
						</a>
					) : null}
				</div>
				<div className="bg-muted flex min-h-0 flex-1 flex-col">
					{url ? (
						<ScrollablePdfPreview
							title={selected?.displayName ?? "Document preview"}
							src={url}
							className="min-h-0 w-full flex-1"
						/>
					) : (
						<div
							className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm"
							role="status"
						>
							{error || "Loading document preview…"}
							{error ? (
								<Button
									type="button"
									variant="outline"
									onClick={() => setRetry(value => value + 1)}
								>
									Retry preview
								</Button>
							) : null}
						</div>
					)}
				</div>
				<div className="flex shrink-0 items-center gap-1 border-t px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
					<Button
						type="button"
						variant="outline"
						className="h-11 px-3"
						aria-label="Previous document"
						disabled={safeIndex <= 0}
						onClick={() => onIndexChange(safeIndex - 1)}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
						Previous
					</Button>
					<p aria-live="polite" className="min-w-0 flex-1 text-center text-sm font-semibold">
						{position}
					</p>
					<Button
						type="button"
						variant="outline"
						className="h-11 px-3"
						aria-label="Next document"
						disabled={safeIndex >= documents.length - 1}
						onClick={() => onIndexChange(safeIndex + 1)}
					>
						Next
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" aria-hidden />
					</Button>
				</div>
			</SheetContent>
		</Sheet>
	)
}
