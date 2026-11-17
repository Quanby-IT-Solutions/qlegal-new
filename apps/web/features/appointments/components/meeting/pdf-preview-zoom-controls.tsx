"use client"

import * as React from "react"
import { Add01Icon, MinusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	clampDocumentZoom,
	DOCUMENT_ZOOM_MAX,
	DOCUMENT_ZOOM_MIN,
} from "@repo/signing-ui"

const ZOOM_STEP = 0.1

export function PdfPreviewZoomControls({
	scale,
	onScaleChange,
	className,
	pageCount,
}: {
	scale: number
	onScaleChange: (next: number) => void
	className?: string
	/** When set, shows a page count chip like the signing ceremony viewer. */
	pageCount?: number | null
}) {
	const zoomOut = () => onScaleChange(clampDocumentZoom(scale - ZOOM_STEP))
	const zoomIn = () => onScaleChange(clampDocumentZoom(scale + ZOOM_STEP))
	const fit = () => onScaleChange(1)

	// Must sit outside any overflow-auto scroll pane (sibling under a relative,
	// overflow-hidden shell) so the bar stays pinned while the PDF scrolls.
	return (
		<div
			className={cn(
				"pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3",
				className
			)}
		>
			<div className="bg-background/95 pointer-events-auto flex items-center gap-0.5 rounded-full border px-1.5 py-1 shadow-lg backdrop-blur">
				{typeof pageCount === "number" && pageCount > 0 ? (
					<>
						<span className="px-2.5 text-center text-xs font-medium tabular-nums">
							{pageCount} {pageCount === 1 ? "page" : "pages"}
						</span>
						<span className="bg-border mx-0.5 h-4 w-px" aria-hidden />
					</>
				) : null}
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8"
					onClick={zoomOut}
					disabled={scale <= DOCUMENT_ZOOM_MIN}
					aria-label="Zoom out"
				>
					<HugeiconsIcon icon={MinusSignIcon} className="size-4" strokeWidth={2} />
				</Button>
				<span className="min-w-[2.75rem] text-center text-xs font-medium tabular-nums">
					{Math.round(scale * 100)}%
				</span>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8"
					onClick={zoomIn}
					disabled={scale >= DOCUMENT_ZOOM_MAX}
					aria-label="Zoom in"
				>
					<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
				</Button>
				<Button type="button" variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={fit}>
					Fit
				</Button>
			</div>
		</div>
	)
}

export function usePdfPreviewZoom(initialScale = 1) {
	const [scale, setScale] = React.useState(() => clampDocumentZoom(initialScale))
	const setClampedScale = React.useCallback((next: number) => {
		setScale(clampDocumentZoom(next))
	}, [])
	return [scale, setClampedScale] as const
}
