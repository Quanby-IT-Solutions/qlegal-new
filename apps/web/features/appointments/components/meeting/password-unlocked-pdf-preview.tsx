"use client"

import * as React from "react"
import { Add01Icon, ArrowLeft01Icon, ArrowRight01Icon, MinusSignIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	applyZoomScrollAnchor,
	clampDocumentZoom,
	DOCUMENT_ZOOM_MAX,
	DOCUMENT_ZOOM_MIN,
	useDocumentZoomGestures,
} from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import { PdfPreviewZoomControls, usePdfPreviewZoom } from "./pdf-preview-zoom-controls"

const ZOOM_STEP = 0.1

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
	toolbarVariant = "floating",
}: {
	blob: Blob
	password: string
	title: string
	className?: string
	onPageCount?: (pageCount: number) => void
	/** Called when unlock fails so the parent can show the password form again. */
	onRetry?: () => void
	/** `"sc"` renders a top bar with 40px page/zoom controls for SC QR Verification V3. */
	toolbarVariant?: "floating" | "sc"
}) {
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const pagesRef = React.useRef<HTMLDivElement>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [loading, setLoading] = React.useState(true)
	const [pageCount, setPageCount] = React.useState<number | null>(null)
	const [currentPage, setCurrentPage] = React.useState(1)
	const [pageDraft, setPageDraft] = React.useState("1")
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

	const jumpToPage = React.useCallback(
		(target: number) => {
			if (!pageCount) return
			const clamped = Math.min(pageCount, Math.max(1, target))
			setCurrentPage(clamped)
			setPageDraft(String(clamped))
			const canvas = pagesRef.current?.querySelector<HTMLCanvasElement>(
				`canvas[data-page-number="${clamped}"]`
			)
			canvas?.scrollIntoView({ behavior: "smooth", block: "start" })
		},
		[pageCount]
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
				setCurrentPage(1)
				setPageDraft("1")
				onPageCount?.(doc.numPages)

				const scrollWidth = scrollRef.current?.clientWidth ?? 0
				for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
					if (cancelled) break
					const page = await doc.getPage(pageNumber)
					const baseViewport = page.getViewport({ scale: 1 })
					const width = scrollWidth || container.clientWidth || baseViewport.width
					const fitScale = Math.max(1, width / baseViewport.width)
					const viewport = page.getViewport({ scale: fitScale * zoom })
					const canvas = document.createElement("canvas")
					canvas.width = Math.floor(viewport.width)
					canvas.height = Math.floor(viewport.height)
					canvas.dataset.pageNumber = String(pageNumber)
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
						? "Could not unlock this sealed PDF for preview. Try Download PDF instead."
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
		<div
			className={cn(
				"relative flex size-full min-h-[50vh] flex-col overflow-hidden",
				className
			)}
		>
			{toolbarVariant === "sc" && !error ? (
				<div className="sc-print-chrome flex flex-wrap items-center justify-between gap-2 border-b border-[#D6DCE8] bg-[#EEF1F6] px-2.5 py-1.5 text-sm font-semibold text-[#0B2A68] print:hidden">
					<div className="flex items-center gap-1.5">
						<button
							type="button"
							aria-label="Previous page"
							disabled={!pageCount || currentPage <= 1}
							onClick={() => jumpToPage(currentPage - 1)}
							className="sc-focus-ring inline-flex size-10 items-center justify-center rounded-[10px] border border-[#D6DCE8] bg-white font-bold text-[#0B2A68] hover:bg-[#F3F6FB] disabled:cursor-not-allowed disabled:opacity-45"
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" aria-hidden />
						</button>
						<label className="flex items-center gap-1.5 text-xs font-semibold text-[#3A3F4B] sm:text-sm">
							<span>Page</span>
							<input
								type="number"
								min={1}
								max={pageCount ?? 1}
								aria-label="Page number"
								value={pageDraft}
								disabled={!pageCount}
								onChange={event => setPageDraft(event.target.value)}
								onBlur={() => {
									const parsed = Number.parseInt(pageDraft, 10)
									if (Number.isFinite(parsed)) jumpToPage(parsed)
									else setPageDraft(String(currentPage))
								}}
								onKeyDown={event => {
									if (event.key === "Enter") {
										const parsed = Number.parseInt(pageDraft, 10)
										if (Number.isFinite(parsed)) jumpToPage(parsed)
									}
								}}
								className="sc-focus-ring h-10 w-12 rounded-[10px] border border-[#64748B] bg-white text-center text-sm font-bold text-[#0B2A68] tabular-nums"
							/>
							<span>of {pageCount ?? "…"}</span>
						</label>
						<button
							type="button"
							aria-label="Next page"
							disabled={!pageCount || currentPage >= pageCount}
							onClick={() => jumpToPage(currentPage + 1)}
							className="sc-focus-ring inline-flex size-10 items-center justify-center rounded-[10px] border border-[#D6DCE8] bg-white font-bold text-[#0B2A68] hover:bg-[#F3F6FB] disabled:cursor-not-allowed disabled:opacity-45"
						>
							<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" aria-hidden />
						</button>
					</div>
					<div className="flex items-center gap-1.5">
						<button
							type="button"
							aria-label="Zoom out"
							disabled={zoom <= DOCUMENT_ZOOM_MIN}
							onClick={() => handleScaleChange(clampDocumentZoom(zoom - ZOOM_STEP))}
							className="sc-focus-ring inline-flex size-10 items-center justify-center rounded-[10px] border border-[#D6DCE8] bg-white font-bold text-[#0B2A68] hover:bg-[#F3F6FB] disabled:cursor-not-allowed disabled:opacity-45"
						>
							<HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} className="size-4" aria-hidden />
						</button>
						<span className="min-w-[2.75rem] text-center text-xs font-bold text-[#0B2A68] tabular-nums">
							{Math.round(zoom * 100)}%
						</span>
						<button
							type="button"
							aria-label="Zoom in"
							disabled={zoom >= DOCUMENT_ZOOM_MAX}
							onClick={() => handleScaleChange(clampDocumentZoom(zoom + ZOOM_STEP))}
							className="sc-focus-ring inline-flex size-10 items-center justify-center rounded-[10px] border border-[#D6DCE8] bg-white font-bold text-[#0B2A68] hover:bg-[#F3F6FB] disabled:cursor-not-allowed disabled:opacity-45"
						>
							<HugeiconsIcon icon={Add01Icon} strokeWidth={2} className="size-4" aria-hidden />
						</button>
					</div>
				</div>
			) : null}

			<div className="relative min-h-0 flex-1 overflow-hidden">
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
						"size-full overflow-auto overscroll-contain bg-[#E5E7EB]",
						error ? "hidden" : undefined
					)}
					aria-hidden={Boolean(error)}
				>
					<div ref={pagesRef} className={cn("min-h-full p-3", toolbarVariant === "floating" && "pb-16")} />
				</div>
				{toolbarVariant === "floating" && !error ? (
					<PdfPreviewZoomControls
						scale={zoom}
						onScaleChange={next => handleScaleChange(next)}
						pageCount={pageCount}
					/>
				) : null}
			</div>
		</div>
	)
}
