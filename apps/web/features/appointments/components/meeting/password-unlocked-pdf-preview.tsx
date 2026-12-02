"use client"

import * as React from "react"

import {
	applyZoomScrollAnchor,
	computeCappedFitWidthScale,
	useDocumentZoomGestures,
} from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import { PdfPreviewZoomControls, usePdfPreviewZoom } from "./pdf-preview-zoom-controls"

/**
 * Renders a DocOnChain sealed (password-protected) PDF in-app using pdf.js.
 * Download still serves the encrypted bytes; this is view-only and does not re-save the file.
 */
export function PasswordUnlockedPdfPreview({
	blob,
	password,
	title,
	className,
	onPageCount,
	onRetry,
}: {
	blob: Blob
	password: string
	title: string
	className?: string
	onPageCount?: (pageCount: number) => void
	/** Called when unlock fails so the parent can show the password form again. */
	onRetry?: () => void
}) {
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const pagesRef = React.useRef<HTMLDivElement>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [loading, setLoading] = React.useState(true)
	const [pageCount, setPageCount] = React.useState<number | null>(null)
	const [zoom, setZoom] = usePdfPreviewZoom(1)
	const zoomRef = React.useRef(zoom)

	React.useEffect(() => {
		zoomRef.current = zoom
	}, [zoom])

	const handleScaleChange = React.useCallback(
		(next: number, anchorClient?: { x: number; y: number }) => {
			const from = zoomRef.current
			setZoom(next)
			const scroll = scrollRef.current
			if (!scroll || !anchorClient || Math.abs(next - from) < 1e-6) return
			requestAnimationFrame(() => {
				applyZoomScrollAnchor({
					container: scroll,
					fromScale: from,
					toScale: next,
					anchorClientX: anchorClient.x,
					anchorClientY: anchorClient.y,
				})
			})
		},
		[setZoom]
	)

	useDocumentZoomGestures({
		containerRef: scrollRef,
		scale: zoom,
		onScaleChange: handleScaleChange,
		enabled: !error && !loading,
	})

	React.useEffect(() => {
		let cancelled = false
		setLoading(true)
		setError(null)

		void (async () => {
			try {
				// Wait a frame so the canvas container is mounted (avoids a stuck spinner when the
				// ref is not ready on the first effect pass).
				await new Promise<void>(resolve => {
					requestAnimationFrame(() => resolve())
				})
				const container = pagesRef.current
				if (!container) {
					throw new Error("Could not render the PDF preview.")
				}
				container.replaceChildren()

				const pdfjs = await import("pdfjs-dist")
				pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
				const data = new Uint8Array(await blob.arrayBuffer())
				const loadingTask = pdfjs.getDocument({ data, password })
				const doc = await loadingTask.promise
				if (cancelled) {
					await loadingTask.destroy()
					return
				}
				setPageCount(doc.numPages)
				onPageCount?.(doc.numPages)

				const scrollWidth = scrollRef.current?.clientWidth ?? 0
				for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
					if (cancelled) break
					const page = await doc.getPage(pageNumber)
					const baseViewport = page.getViewport({ scale: 1 })
					const paneWidth = scrollWidth || container.clientWidth
					// p-3 on the pages container; never enlarge past 100% (WYSIWYG).
					const availableWidth = Math.max(0, paneWidth - 24) || baseViewport.width
					const fitScale = computeCappedFitWidthScale(availableWidth, baseViewport.width)
					const viewport = page.getViewport({ scale: fitScale * zoom })
					const canvas = document.createElement("canvas")
					canvas.width = Math.floor(viewport.width)
					canvas.height = Math.floor(viewport.height)
					canvas.className = "bg-background mx-auto mb-3 block max-w-none shadow-sm"
					canvas.setAttribute("aria-label", `${title} page ${pageNumber}`)
					const context = canvas.getContext("2d")
					if (!context) throw new Error("Could not render the PDF preview.")
					container.appendChild(canvas)
					await page.render({ canvas, canvasContext: context, viewport }).promise
				}

				await loadingTask.destroy()
				if (!cancelled) setLoading(false)
			} catch (e) {
				if (cancelled) return
				const message = e instanceof Error ? e.message : "Could not open the sealed PDF preview."
				setError(
					/password|encrypted/i.test(message)
						? "Could not unlock this sealed PDF for preview. Use Download PDF and open it with the document password."
						: message
				)
				setLoading(false)
			}
		})()

		return () => {
			cancelled = true
			pagesRef.current?.replaceChildren()
		}
	}, [blob, onPageCount, password, title, zoom])

	return (
		<div className={cn("relative size-full min-h-[50vh] overflow-hidden", className)}>
			{loading ? (
				<div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
					<Spinner className="size-8" />
				</div>
			) : null}
			{error ? (
				<div className="text-muted-foreground flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 px-6 text-center text-sm">
					<p>{error}</p>
					{onRetry ? (
						<Button type="button" variant="outline" size="sm" onClick={onRetry}>
							Try another password
						</Button>
					) : null}
				</div>
			) : null}
			{/* Scroll pane is separate from the zoom chrome so the bar stays pinned. */}
			<div
				ref={scrollRef}
				className={cn(
					"size-full overflow-auto overscroll-contain",
					error ? "hidden" : undefined
				)}
				aria-hidden={Boolean(error)}
			>
				<div ref={pagesRef} className="min-h-full p-3 pb-16" />
			</div>
			{!error ? (
				<PdfPreviewZoomControls
					scale={zoom}
					onScaleChange={next => handleScaleChange(next)}
					pageCount={pageCount}
				/>
			) : null}
		</div>
	)
}
