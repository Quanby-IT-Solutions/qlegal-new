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

/** Pointer travel on the handle or header that starts a drag rather than a tap. */
const SHEET_DRAG_START_PX = 6
/** Release speed (px/ms) that flings the sheet open or shut regardless of position. */
const SHEET_FLING_VELOCITY = 0.4
/** Snap animation length; the settle also ends on a timer in case transitionend never fires. */
const SHEET_SETTLE_MS = 220

/**
 * Sheet drag in progress (or settling after release). `offset` is how far the expanded
 * sheet is pushed down, from 0 (fully open) to `range` (only the collapsed part showing).
 */
type SheetDrag = {
	fromExpanded: boolean
	offset: number
	range: number | null
	settling: boolean
	target: boolean
}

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
	expandedClassName,
	title,
	hint,
	renderRowActions,
	renderRowMeta,
	hideRowPreview = false,
	renderRowEnd,
	label = "Uploaded documents",
	selectionMissing = false,
	offscreen = false,
	floatingAction,
	collapsedBottomSpacerClassName = FLOATING_NEXT_SPACER,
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
	/** Extra classes while open (and while dragging), e.g. a fixed open height. */
	expandedClassName?: string
	/** Fixed header title, collapsed and expanded (the count shows under it). */
	title?: string
	/** One line at the top of the open list. */
	hint?: React.ReactNode
	/**
	 * Actions on their own line under each row, e.g. Replace and Remove. `openPreview`
	 * opens this sheet's own full-screen preview on that document.
	 */
	renderRowActions?: (
		doc: UploadedDocument,
		index: number,
		helpers: { openPreview: () => void }
	) => React.ReactNode
	/** Replaces the size line under the file name (e.g. size · Latest version and a chip). */
	renderRowMeta?: (doc: UploadedDocument, index: number) => React.ReactNode
	/** Drop the eye button on each row (a caller's row action opens the preview instead). */
	hideRowPreview?: boolean
	/** Trailing content on the file-name row, e.g. a fee. */
	renderRowEnd?: (doc: UploadedDocument, index: number) => React.ReactNode
	/** Accessible name of the sheet. */
	label?: string
	/** Next was tapped before any document was picked: rows and radio buttons turn red. */
	selectionMissing?: boolean
	/**
	 * Slide the sheet off screen and out of sight while the on-screen keyboard is up for a
	 * field elsewhere on the page. It stays mounted, so its open/closed state and height
	 * come back untouched.
	 */
	offscreen?: boolean
	/**
	 * A round button that rides on the sheet's top edge, right side (e.g. QChat). It lives
	 * inside the sheet, so it follows the edge as the sheet opens, closes or is dragged.
	 */
	floatingAction?: React.ReactNode
	/**
	 * Room under the collapsed header for whatever is pinned over the sheet's bottom (the
	 * floating Next, or a page's Cancel row). Defaults to the create transaction clearance.
	 */
	collapsedBottomSpacerClassName?: string
}) {
	const [expandedState, setExpandedState] = React.useState(false)
	const expanded = expandedProp ?? expandedState
	const setExpanded = (next: boolean | ((value: boolean) => boolean)) => {
		const value = typeof next === "function" ? next(expanded) : next
		if (expandedProp === undefined) setExpandedState(value)
		onExpandedChange?.(value)
	}
	const [previewIndex, setPreviewIndex] = React.useState<number | null>(null)
	const [drag, setDrag] = React.useState<SheetDrag | null>(null)
	const sectionRef = React.useRef<HTMLElement>(null)
	const handleRef = React.useRef<HTMLButtonElement>(null)
	const headerRef = React.useRef<HTMLButtonElement>(null)
	const listRef = React.useRef<HTMLDivElement>(null)
	const gesture = React.useRef<{
		pointerId: number
		startY: number
		moved: boolean
		samples: Array<{ y: number; t: number }>
	} | null>(null)
	const suppressHeaderClick = React.useRef(false)
	const listId = React.useId()
	const showList = expanded || drag !== null

	// First frame of a drag renders the list; measure how far the sheet can travel before paint.
	React.useLayoutEffect(() => {
		if (!drag || drag.range !== null) return
		const section = sectionRef.current
		const list = listRef.current
		const collapsedHeight =
			(handleRef.current?.offsetHeight ?? 0) +
			(headerRef.current?.offsetHeight ?? 0) +
			(list ? parseFloat(getComputedStyle(list).paddingBottom) || 0 : 0)
		const range = Math.max(0, (section?.offsetHeight ?? 0) - collapsedHeight)
		setDrag(value =>
			value && value.range === null
				? { ...value, range, offset: value.fromExpanded ? 0 : range }
				: value
		)
	}, [drag])

	const commitExpanded = React.useCallback(
		(value: boolean) => {
			if (expandedProp === undefined) setExpandedState(value)
			onExpandedChange?.(value)
		},
		[expandedProp, onExpandedChange]
	)
	const finishSettle = () => {
		if (!drag?.settling) return
		setDrag(null)
		commitExpanded(drag.target)
	}

	React.useEffect(() => {
		if (!drag?.settling) return
		const target = drag.target
		const timer = window.setTimeout(() => {
			setDrag(null)
			commitExpanded(target)
		}, SHEET_SETTLE_MS + 80)
		return () => window.clearTimeout(timer)
	}, [drag, commitExpanded])

	const startGesture = (event: React.PointerEvent<HTMLElement>) => {
		if (event.button !== 0 || drag?.settling) return
		gesture.current = {
			pointerId: event.pointerId,
			startY: event.clientY,
			moved: false,
			samples: [{ y: event.clientY, t: event.timeStamp }],
		}
		event.currentTarget.setPointerCapture?.(event.pointerId)
	}
	const moveGesture = (event: React.PointerEvent<HTMLElement>) => {
		const g = gesture.current
		if (!g || g.pointerId !== event.pointerId) return
		const travel = event.clientY - g.startY
		if (!g.moved && Math.abs(travel) < SHEET_DRAG_START_PX) return
		g.moved = true
		g.samples = [...g.samples.slice(-4), { y: event.clientY, t: event.timeStamp }]
		setDrag(value => {
			const base = value ?? {
				fromExpanded: expanded,
				offset: 0,
				range: null,
				settling: false,
				target: expanded,
			}
			if (base.range === null) return base
			const start = base.fromExpanded ? 0 : base.range
			return { ...base, offset: Math.min(Math.max(start + travel, 0), base.range) }
		})
	}
	/** Snap to open or shut from the release speed, else from how far it was dragged. */
	const endGesture = (event: React.PointerEvent<HTMLElement>, cancelled = false) => {
		const g = gesture.current
		if (!g || g.pointerId !== event.pointerId) return false
		gesture.current = null
		if (!g.moved) return false
		suppressHeaderClick.current = true
		const firstSample = g.samples[0]!
		const lastSample = { y: event.clientY, t: event.timeStamp }
		const elapsed = Math.max(1, lastSample.t - firstSample.t)
		const velocity = (lastSample.y - firstSample.y) / elapsed
		const value = drag
		if (!value || value.range === null || value.range === 0) {
			// Nothing measured to animate across: go by the drag direction.
			setDrag(null)
			commitExpanded(cancelled ? expanded : lastSample.y < g.startY)
			return true
		}
		const target = cancelled
			? value.fromExpanded
			: velocity <= -SHEET_FLING_VELOCITY
				? true
				: velocity >= SHEET_FLING_VELOCITY
					? false
					: value.offset < value.range / 2
		if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
			setDrag(null)
			commitExpanded(target)
			return true
		}
		setDrag({ ...value, settling: true, target, offset: target ? 0 : value.range })
		return true
	}

	const first = documents[0]
	if (!first) return null
	const current =
		selectedIndex !== null && selectedIndex >= 0 ? documents[selectedIndex] : undefined
	const peek = current ?? first
	return (
		<>
			{/*
			  Open height uses lvh, not dvh. iOS Safari shrinks dvh (and often the layout
			  viewport) when the keyboard opens; this sheet is position:fixed; bottom:0, so a
			  dvh max-height retargets to the visible area above the keyboard and the sheet
			  appears to grow over the form. lvh stays at the pre-keyboard size. The viewport
			  cap applies only while the list is shown; a collapsed sheet is content-sized so
			  a keyboard resize cannot stretch it or snap it open.
			*/}
			<section
				ref={sectionRef}
				aria-label={label}
				data-state={expanded ? "expanded" : "collapsed"}
				data-dragging={drag ? "" : undefined}
				data-offscreen={offscreen ? "" : undefined}
				className={cn(
					"bg-card text-card-foreground fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t shadow-[0_-8px_28px_-12px_rgb(0_0_0/0.18)]",
					showList && "max-h-[min(70lvh,calc(100lvh-7rem))]",
					className,
					showList && expandedClassName,
					drag?.settling && "transition-transform duration-200 ease-out",
					offscreen && "pointer-events-none invisible translate-y-full"
				)}
				style={drag ? { transform: `translateY(${drag.offset}px)` } : undefined}
				onTransitionEnd={event => {
					if (event.target === event.currentTarget && event.propertyName === "transform")
						finishSettle()
				}}
			>
				{floatingAction ? (
					<div className="absolute right-4 bottom-full mb-3 flex">{floatingAction}</div>
				) : null}
				{/* The handle and the header drag the sheet; the list below keeps its own scroll. */}
				<button
					ref={handleRef}
					type="button"
					tabIndex={-1}
					aria-hidden="true"
					className="flex h-6 w-full shrink-0 cursor-grab touch-none items-center justify-center pt-2"
					onPointerDown={startGesture}
					onPointerMove={moveGesture}
					onPointerUp={event => {
						if (!endGesture(event)) setExpanded(value => !value)
						suppressHeaderClick.current = false
					}}
					onPointerCancel={event => endGesture(event, true)}
				>
					<span className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
				</button>
				<button
					ref={headerRef}
					type="button"
					aria-expanded={expanded}
					aria-controls={listId}
					onPointerDown={startGesture}
					onPointerMove={moveGesture}
					onPointerUp={event => endGesture(event)}
					onPointerCancel={event => endGesture(event, true)}
					onClick={() => {
						// A drag that ends on the header is not also a tap.
						if (suppressHeaderClick.current) {
							suppressHeaderClick.current = false
							return
						}
						setExpanded(value => !value)
					}}
					className={cn(
						"focus-visible:ring-ring flex min-h-16 w-full shrink-0 touch-none items-center gap-3 px-4 pt-1.5 pb-2 text-left outline-none focus-visible:ring-2",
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
							title={expanded || title ? undefined : peek.displayName}
						>
							{title ?? (expanded ? "Uploaded documents" : peek.displayName)}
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
					ref={listRef}
					id={listId}
					hidden={!showList}
					data-testid="uploaded-documents-sheet-list"
					className={cn(
						"min-h-0 flex-1 overflow-y-auto overscroll-contain px-4",
						FLOATING_NEXT_CLEARANCE
					)}
				>
					{hint ? (
						<p className="text-muted-foreground mb-3 px-0.5 text-[12.5px] leading-[1.45]">{hint}</p>
					) : null}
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
										{renderRowMeta ? (
											renderRowMeta(doc, index)
										) : (
											<span className="text-muted-foreground block text-xs">
												{formatBytes(doc.sizeBytes)}
											</span>
										)}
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
										isCurrent && "border-2 border-[#1e3a8a] dark:border-[#8fb4ff]",
										onSelect && selectionMissing && "border-destructive border-[1.5px]",
										renderRowActions && "flex-wrap gap-y-2 pt-2 pr-2 pb-2.5"
									)}
								>
									{onSelect ? (
										<button
											type="button"
											aria-current={isCurrent ? "true" : undefined}
											onClick={() => onSelect(index)}
											className="focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2"
										>
											<span
												aria-hidden="true"
												data-testid="uploaded-document-radio"
												data-checked={isCurrent ? "true" : undefined}
												className={cn(
													"border-muted-foreground bg-background flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.75px]",
													isCurrent && "border-[#1e3a8a] dark:border-[#8fb4ff]",
													selectionMissing &&
														"border-destructive shadow-[0_0_0_3px_color-mix(in_oklab,var(--destructive)_20%,transparent)]"
												)}
											>
												<span
													className={cn(
														"size-3 rounded-full",
														isCurrent ? "bg-[#1e3a8a] dark:bg-[#8fb4ff]" : "bg-transparent"
													)}
												/>
											</span>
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
									{renderRowEnd ? (
										<span className="ml-auto shrink-0 pl-2">{renderRowEnd(doc, index)}</span>
									) : null}
									{hideRowPreview ? null : (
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
									)}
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
									{renderRowActions ? (
										<div className="w-full min-w-0">
											{renderRowActions(doc, index, {
												openPreview: () => setPreviewIndex(index),
											})}
										</div>
									) : null}
								</li>
							)
						})}
					</ul>
				</div>
				{showList ? null : (
					<div aria-hidden="true" className={cn("shrink-0", collapsedBottomSpacerClassName)} />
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
