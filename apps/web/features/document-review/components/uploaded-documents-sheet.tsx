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
 *
 * On the details step it is the document switcher: rows pick a document, the current
 * one is outlined (and shown in the collapsed header), and finished ones say Done.
 */
export function UploadedDocumentsSheet({
	documents,
	onRemove,
	loadFile = fetchReviewFileBlob,
	className,
	expanded: expandedProp,
	onExpandedChange,
	selectedIndex = null,
	onSelect,
	isDone,
}: {
	documents: UploadedDocument[]
	/** Omit to list the files without a remove button (e.g. on the details step). */
	onRemove?: (fileObjectId: string) => void
	loadFile?: (id: string) => Promise<Blob>
	className?: string
	/** Controlled open state; omit to let the sheet manage it. */
	expanded?: boolean
	onExpandedChange?: (expanded: boolean) => void
	/** The document being edited: outlined, and shown in the collapsed header. */
	selectedIndex?: number | null
	/** Makes each row pick its document (the details step). */
	onSelect?: (index: number) => void
	/** Rows whose details are complete get a pale fill and a Done badge. */
	isDone?: (doc: UploadedDocument, index: number) => boolean
}) {
	const [expandedState, setExpandedState] = React.useState(false)
	const expanded = expandedProp ?? expandedState
	const setExpanded = (next: boolean | ((value: boolean) => boolean)) => {
		const value = typeof next === "function" ? next(expanded) : next
		if (expandedProp === undefined) setExpandedState(value)
		onExpandedChange?.(value)
	}
	const [previewIndex, setPreviewIndex] = React.useState<number | null>(null)
	const dragStartY = React.useRef<number | null>(null)
	const listId = React.useId()
	const first = documents[0]
	if (!first) return null
	const current =
		selectedIndex !== null && selectedIndex >= 0 ? documents[selectedIndex] : undefined
	const peek = current ?? first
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
					className={cn(
						"focus-visible:ring-ring flex min-h-16 w-full shrink-0 items-center gap-3 px-4 pt-1.5 pb-2 text-left outline-none focus-visible:ring-2",
						!expanded &&
							current &&
							"mx-3 w-auto rounded-[14px] border-2 border-[#1e3a8a] pr-1 pl-2.5 dark:border-[#8fb4ff]"
					)}
				>
					<span className="bg-background text-destructive flex size-11 shrink-0 items-center justify-center rounded-xl border">
						<HugeiconsIcon icon={File01Icon} className="size-5" aria-hidden />
					</span>
					<span className="min-w-0 flex-1">
						<span
							className="block truncate text-base font-semibold"
							title={expanded ? undefined : peek.displayName}
						>
							{expanded ? "Uploaded documents" : peek.displayName}
						</span>
						<span className="text-muted-foreground mt-0.5 block text-xs">
							{!expanded && current && selectedIndex !== null
								? quoteDocumentPositionLabel(selectedIndex, documents.length)
								: documentCountLabel(documents.length)}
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
						{documents.map((doc, index) => {
							const isCurrent = current !== undefined && index === selectedIndex
							const done = isDone?.(doc, index) ?? false
							const fileInfo = (
								<>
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
								</>
							)
							return (
								<li
									key={doc.fileObjectId}
									className={cn(
										"bg-background flex min-h-15 items-center gap-2.5 rounded-xl border py-1.5 pr-1 pl-2.5",
										done &&
											!isCurrent &&
											"border-[color:color-mix(in_oklab,#3b82f6_28%,var(--border))] bg-[color:color-mix(in_oklab,#3b82f6_12%,var(--background))]",
										isCurrent && "border-2 border-[#1e3a8a] dark:border-[#8fb4ff]"
									)}
								>
									{onSelect ? (
										<button
											type="button"
											aria-current={isCurrent ? "true" : undefined}
											onClick={() => onSelect(index)}
											className="focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2"
										>
											{fileInfo}
											<span className="sr-only">
												{isCurrent ? ", current document" : ""}
												{done ? ", details complete" : ""}
											</span>
										</button>
									) : (
										fileInfo
									)}
									{done ? (
										<span
											aria-hidden="true"
											className="inline-flex h-[22px] shrink-0 items-center rounded-full bg-[color:color-mix(in_oklab,#2563eb_16%,var(--background))] px-2 text-[11px] font-bold text-[#1d4ed8] dark:bg-[color:color-mix(in_oklab,#60a5fa_22%,transparent)] dark:text-[#bfdbfe]"
										>
											Done
										</span>
									) : null}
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
							)
						})}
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
