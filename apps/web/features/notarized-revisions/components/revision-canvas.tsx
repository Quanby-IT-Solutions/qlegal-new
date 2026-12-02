"use client"

import * as React from "react"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	ArrowTurnBackwardIcon,
	ArrowTurnForwardIcon,
	MinusSignIcon,
	PlusSignIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	REVISION_TEXT_OVERLAY_MAX,
	type NotarizedRevisionPage,
	type RevisionOverrides,
	type RevisionTextOverlay,
	type RevisionWarning,
	type SealCardPosition,
} from "@repo/contracts"
import { clampDocumentZoom } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

import {
	clampOverlay,
	newOverlay,
	removeOverlay,
	sealCardPosition,
	setSealCard,
	upsertOverlay,
} from "../lib/overrides"
import { RevisionPdfDocument, RevisionPdfPage, type LoadedPdf } from "./revision-pdf"
import { SealCardBox } from "./seal-card-box"
import { TextOverlayBox } from "./text-overlay-box"

type Selection = { kind: "seal"; page: number } | { kind: "overlay"; id: string } | null

/**
 * T-015 editor canvas: the watermarked backdrop (ink, certificate, header baked in) with the
 * movable seal card and text boxes drawn over it. Nothing here touches signature fields.
 */
export function RevisionCanvas({
	backdrop,
	pages,
	overrides,
	warnings,
	disabled,
	canUndo,
	canRedo,
	onUndo,
	onRedo,
	onPreview,
	onCommit,
	regions,
	highlightKey,
	onRegionClick,
}: {
	backdrop: LoadedPdf
	pages: NotarizedRevisionPage[]
	overrides: RevisionOverrides
	warnings: RevisionWarning[]
	disabled: boolean
	canUndo: boolean
	canRedo: boolean
	onUndo: () => void
	onRedo: () => void
	onPreview?: () => void
	/** A finished change (one undo step, autosaved). */
	onCommit: (next: RevisionOverrides) => void
	/** T-015b: certificate field key -> printed region (top-left origin, PDF points). */
	regions?: Record<string, { page: number; x: number; y: number; width: number; height: number }>
	/** T-015b: the field row being hovered or focused. */
	highlightKey?: string | null
	/** T-015b: a printed region was clicked; focus its row. */
	onRegionClick?: (key: string) => void
}) {
	const [pageNumber, setPageNumber] = React.useState(1)
	const [zoom, setZoom] = React.useState(1)
	const [adding, setAdding] = React.useState(false)
	const [selection, setSelection] = React.useState<Selection>(null)
	const [focusOverlayId, setFocusOverlayId] = React.useState<string | null>(null)
	// Live drag state, so a drag is one undo step.
	const [live, setLive] = React.useState<RevisionOverrides | null>(null)
	const shown = live ?? overrides
	const highlighted = highlightKey ? regions?.[highlightKey] : undefined
	// Show the page that holds the highlighted region (never moves keyboard focus).
	React.useEffect(() => {
		if (highlighted) setPageNumber(highlighted.page)
	}, [highlighted])

	const page = pages.find(item => item.page === pageNumber) ?? pages[0]
	const stageRef = React.useRef<HTMLDivElement>(null)
	const [stageWidth, setStageWidth] = React.useState(800)
	React.useEffect(() => {
		const node = stageRef.current
		if (!node) return
		const observer = new ResizeObserver(entries => {
			const width = entries[0]?.contentRect.width
			if (width) setStageWidth(width)
		})
		observer.observe(node)
		return () => observer.disconnect()
	}, [])

	if (!page) return null
	const fitScale = Math.max(0.2, (stageWidth - 32) / page.visualWidth)
	const scale = fitScale * zoom
	const overflowIds = new Set(
		warnings.filter(warning => warning.code === "TEXT_OVERFLOW").map(warning => warning.overlayId)
	)
	const sealPosition = sealCardPosition(shown, page)
	const sealSelected = selection?.kind === "seal" && selection.page === page.page
	const pageOverlays = shown.textOverlays.filter(overlay => overlay.page === page.page)
	const canAddText =
		!disabled && !page.isCertificate && shown.textOverlays.length < REVISION_TEXT_OVERLAY_MAX

	const commit = (next: RevisionOverrides) => {
		setLive(null)
		onCommit(next)
	}
	const liveSeal = (position: SealCardPosition) => setLive(setSealCard(overrides, page, position))
	const commitSeal = (position: SealCardPosition) => commit(setSealCard(overrides, page, position))
	const liveOverlay = (overlay: RevisionTextOverlay) =>
		setLive(upsertOverlay(overrides, clampOverlay(overlay, page)))
	const commitOverlay = (overlay: RevisionTextOverlay) =>
		commit(upsertOverlay(overrides, clampOverlay(overlay, page)))

	const readout =
		selection?.kind === "seal" && sealPosition
			? `Seal ${sealPosition.x.toFixed(1)}, ${sealPosition.y.toFixed(1)} pt`
			: selection?.kind === "overlay"
				? (() => {
						const overlay = shown.textOverlays.find(item => item.id === selection.id)
						return overlay ? `Text ${overlay.x.toFixed(1)}, ${overlay.y.toFixed(1)} pt` : ""
					})()
				: ""

	const sealHint = page.isCertificate
		? "No seal card on certificate pages"
		: !page.sealCardMovable
			? "Seal cards are not used on this layout"
			: null

	return (
		<div className="flex min-h-0 flex-col gap-2">
			<div
				className="bg-card flex flex-wrap items-center gap-1.5 rounded-lg border p-1.5"
				role="toolbar"
				aria-label="Editor tools"
			>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Previous page"
					disabled={pageNumber <= 1}
					onClick={() => setPageNumber(current => Math.max(1, current - 1))}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
				</Button>
				<span className="text-muted-foreground min-w-24 text-center text-xs">
					{page.isCertificate ? "Certificate page" : `Page ${page.page}`} of {pages.length}
				</span>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Next page"
					disabled={pageNumber >= pages.length}
					onClick={() => setPageNumber(current => Math.min(pages.length, current + 1))}
				>
					<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
				</Button>
				<span className="bg-border mx-1 h-5 w-px" aria-hidden />
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Zoom out"
					onClick={() => setZoom(current => clampDocumentZoom(current - 0.25))}
				>
					<HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} />
				</Button>
				<Button type="button" size="sm" variant="ghost" onClick={() => setZoom(1)}>
					{Math.round(zoom * 100)}%
				</Button>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Zoom in"
					onClick={() => setZoom(current => clampDocumentZoom(current + 0.25))}
				>
					<HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
				</Button>
				<span className="bg-border mx-1 h-5 w-px" aria-hidden />
				<Button
					type="button"
					size="sm"
					variant={adding ? "default" : "outline"}
					aria-pressed={adding}
					disabled={!canAddText}
					onClick={() => setAdding(current => !current)}
				>
					Add text
				</Button>
				{page.sealCardMovable && page.sealCardDefault ? (
					<Button
						type="button"
						size="sm"
						variant="ghost"
						disabled={disabled || !overrides.sealCards[String(page.page)]}
						onClick={() => commit(setSealCard(overrides, page, null))}
					>
						Reset position
					</Button>
				) : sealHint ? (
					<span className="text-muted-foreground text-xs">{sealHint}</span>
				) : null}
				<span className="bg-border mx-1 h-5 w-px" aria-hidden />
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Undo"
					disabled={!canUndo || disabled}
					onClick={onUndo}
				>
					<HugeiconsIcon icon={ArrowTurnBackwardIcon} strokeWidth={2} />
				</Button>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label="Redo"
					disabled={!canRedo || disabled}
					onClick={onRedo}
				>
					<HugeiconsIcon icon={ArrowTurnForwardIcon} strokeWidth={2} />
				</Button>
				<span className="text-muted-foreground ml-auto text-xs tabular-nums" aria-live="polite">
					{readout}
				</span>
				{onPreview ? (
					<Button type="button" size="sm" variant="outline" onClick={onPreview}>
						Preview draft
					</Button>
				) : null}
			</div>

			<div
				ref={stageRef}
				className="bg-muted/40 relative min-h-[60vh] overflow-auto rounded-lg border p-4"
			>
				<p className="sr-only">DRAFT REVISION – NOT VALID</p>
				{backdrop.status === "loading" ? (
					<Skeleton className="mx-auto h-[70vh] w-full max-w-3xl" />
				) : backdrop.status === "error" ? (
					<p role="alert" className="text-sm text-red-700 dark:text-red-300">
						{backdrop.message}
					</p>
				) : (
					<RevisionPdfDocument bytes={backdrop.bytes}>
						<RevisionPdfPage
							pageNumber={page.page}
							widthPx={page.visualWidth * scale}
							heightPx={page.visualHeight * scale}
							label={page.isCertificate ? "Certificate page" : `Document page ${page.page}`}
							overlay={
								<div
									className={adding ? "absolute inset-0 cursor-crosshair" : "absolute inset-0"}
									onPointerDown={event => {
										if (event.target !== event.currentTarget) return
										if (!adding) {
											setSelection(null)
											return
										}
										const rect = event.currentTarget.getBoundingClientRect()
										const overlay = newOverlay(crypto.randomUUID(), page, {
											x: (event.clientX - rect.left) / scale,
											y: (event.clientY - rect.top) / scale,
										})
										setAdding(false)
										setSelection({ kind: "overlay", id: overlay.id })
										setFocusOverlayId(overlay.id)
										commit(upsertOverlay(overrides, overlay))
									}}
								>
									<Tooltip>
										<TooltipTrigger
											render={
												<span
													className="absolute top-1 left-1 rounded-sm bg-neutral-800/70 px-1 text-[10px] text-white"
													aria-description="Signatures are locked"
												/>
											}
										>
											Signatures are locked
										</TooltipTrigger>
										<TooltipContent>Signatures are locked</TooltipContent>
									</Tooltip>
									{page.isCertificate && regions && !adding
										? Object.entries(regions)
												.filter(([, region]) => region.page === page.page)
												.map(([key, region]) => (
													<button
														key={key}
														type="button"
														tabIndex={-1}
														aria-hidden
														data-region-key={key}
														className={
															highlightKey === key
																? "ring-ring absolute rounded-sm ring-2"
																: "absolute rounded-sm"
														}
														style={{
															left: region.x * scale,
															top: region.y * scale,
															width: region.width * scale,
															height: region.height * scale,
														}}
														onClick={() => onRegionClick?.(key)}
													/>
												))
										: null}
									{page.sealCardMovable && page.sealCardDefault && sealPosition ? (
										<SealCardBox
											position={sealPosition}
											size={page.sealCardDefault}
											scale={scale}
											selected={sealSelected}
											disabled={disabled}
											onSelect={() => setSelection({ kind: "seal", page: page.page })}
											onMove={liveSeal}
											onCommit={commitSeal}
										/>
									) : null}
									{pageOverlays.map(overlay => (
										<TextOverlayBox
											key={overlay.id}
											overlay={overlay}
											scale={scale}
											selected={selection?.kind === "overlay" && selection.id === overlay.id}
											overflowing={overflowIds.has(overlay.id)}
											disabled={disabled}
											autoFocus={focusOverlayId === overlay.id}
											onSelect={() => setSelection({ kind: "overlay", id: overlay.id })}
											onMove={liveOverlay}
											onCommit={commitOverlay}
											onDelete={() => {
												setSelection(null)
												commit(removeOverlay(overrides, overlay.id))
											}}
										/>
									))}
								</div>
							}
						/>
					</RevisionPdfDocument>
				)}
			</div>
		</div>
	)
}
