"use client"

import * as React from "react"
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist"

import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

const MAX_PAGE_PIXELS = 6_000_000
const PAGE_OVERSCAN = 600

export function ScrollablePdfPreview({
	src,
	title,
	className,
	withCredentials = false,
	onVisiblePageChange,
}: {
	src: string
	title: string
	className?: string
	/** Only opt in for an authenticated API URL. Blob and public URLs need no cookies. */
	withCredentials?: boolean
	/** Called with the page currently in view (1-based) and the page count, as the reader scrolls. */
	onVisiblePageChange?: (page: number, pageCount: number) => void
}) {
	return (
		<PdfPreviewDocument
			key={`${src}:${withCredentials}`}
			src={src}
			title={title}
			className={className}
			withCredentials={withCredentials}
			onVisiblePageChange={onVisiblePageChange}
		/>
	)
}

function PdfPreviewDocument({
	src,
	title,
	className,
	withCredentials,
	onVisiblePageChange,
}: {
	src: string
	title: string
	className?: string
	withCredentials: boolean
	onVisiblePageChange?: (page: number, pageCount: number) => void
}) {
	const [document, setDocument] = React.useState<PDFDocumentProxy | null>(null)
	const [aspectRatio, setAspectRatio] = React.useState(1 / Math.SQRT2)
	const [error, setError] = React.useState(false)
	const [width, setWidth] = React.useState(0)
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const pagesRef = React.useRef<HTMLDivElement>(null)

	React.useEffect(() => {
		let cancelled = false
		let loadingTask: PDFDocumentLoadingTask | undefined
		void (async () => {
			try {
				const pdfjs = await import("pdfjs-dist")
				if (cancelled) return
				pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
				loadingTask = pdfjs.getDocument({ url: src, withCredentials })
				const pdf = await loadingTask.promise
				if (cancelled) return
				const firstPage = await pdf.getPage(1)
				if (cancelled) return
				const viewport = firstPage.getViewport({ scale: 1 })
				setAspectRatio(viewport.width / viewport.height)
				firstPage.cleanup()
				setDocument(pdf)
			} catch {
				if (!cancelled) {
					setError(true)
					void loadingTask?.destroy().catch(() => undefined)
				}
			}
		})()
		return () => {
			cancelled = true
			void loadingTask?.destroy().catch(() => undefined)
		}
	}, [src, withCredentials])

	React.useEffect(() => {
		const container = pagesRef.current
		if (!container) return
		const measure = () => setWidth(Math.max(0, Math.floor(container.getBoundingClientRect().width)))
		measure()
		if (typeof ResizeObserver !== "undefined") {
			const observer = new ResizeObserver(measure)
			observer.observe(container)
			return () => observer.disconnect()
		}
		window.addEventListener("resize", measure)
		return () => window.removeEventListener("resize", measure)
	}, [])

	const onVisiblePageChangeRef = React.useRef(onVisiblePageChange)
	React.useEffect(() => {
		onVisiblePageChangeRef.current = onVisiblePageChange
	}, [onVisiblePageChange])

	React.useEffect(() => {
		const root = scrollRef.current
		const pages = pagesRef.current
		if (!document || !root || !pages || !onVisiblePageChangeRef.current) return
		const pageCount = document.numPages
		let lastReported = 0
		const report = () => {
			const callback = onVisiblePageChangeRef.current
			if (!callback) return
			const readingLine = root.getBoundingClientRect().top + root.clientHeight / 3
			let current = 1
			pages.querySelectorAll<HTMLElement>("[data-pdf-page]").forEach((element, index) => {
				if (element.getBoundingClientRect().top <= readingLine) current = index + 1
			})
			if (current === lastReported) return
			lastReported = current
			callback(current, pageCount)
		}
		report()
		root.addEventListener("scroll", report, { passive: true })
		return () => root.removeEventListener("scroll", report)
	}, [document])

	return (
		<div
			ref={scrollRef}
			role="region"
			aria-label={title}
			title={title}
			tabIndex={0}
			aria-busy={!document && !error}
			className={cn(
				"bg-muted/30 focus-visible:ring-ring size-full overflow-auto overscroll-contain rounded-md outline-none focus-visible:ring-2",
				className
			)}
		>
			<div ref={pagesRef} className="mx-auto w-full max-w-5xl space-y-3 p-3">
				{error ? (
					<div
						className="text-muted-foreground flex min-h-48 flex-col items-center justify-center gap-3 px-5 text-center text-sm"
						role="alert"
					>
						<p>Could not display this PDF.</p>
						<a
							href={src}
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary underline underline-offset-4"
						>
							Open the original PDF
						</a>
					</div>
				) : document ? (
					<>
						<a
							href={src}
							target="_blank"
							rel="noopener noreferrer"
							className="text-primary sr-only focus:not-sr-only"
						>
							Open the original PDF for accessible text
						</a>
						{Array.from({ length: document.numPages }, (_, index) => (
							<PdfPreviewPage
								key={index + 1}
								pdf={document}
								pageNumber={index + 1}
								width={Math.max(0, width - 24)}
								defaultAspectRatio={aspectRatio}
								scrollRef={scrollRef}
							/>
						))}
					</>
				) : (
					<div
						className="text-muted-foreground flex min-h-48 items-center justify-center gap-2 text-sm"
						role="status"
					>
						<Spinner className="size-5" />
						Loading PDF…
					</div>
				)}
			</div>
		</div>
	)
}

function PdfPreviewPage({
	pdf,
	pageNumber,
	width,
	defaultAspectRatio,
	scrollRef,
}: {
	pdf: PDFDocumentProxy
	pageNumber: number
	width: number
	defaultAspectRatio: number
	scrollRef: React.RefObject<HTMLDivElement | null>
}) {
	const pageRef = React.useRef<HTMLDivElement>(null)
	const canvasRef = React.useRef<HTMLCanvasElement>(null)
	const [visible, setVisible] = React.useState(pageNumber === 1)
	const [ratio, setRatio] = React.useState(defaultAspectRatio)
	const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading")

	React.useEffect(() => {
		const element = pageRef.current
		const root = scrollRef.current
		if (!element || !root) return
		if (typeof IntersectionObserver !== "undefined") {
			const observer = new IntersectionObserver(
				entries => {
					for (const entry of entries)
						if (entry.target === element) setVisible(entry.isIntersecting)
				},
				{ root, rootMargin: `${PAGE_OVERSCAN}px 0px` }
			)
			observer.observe(element)
			return () => observer.disconnect()
		}
		const measure = () => {
			const bounds = element.getBoundingClientRect()
			const viewport = root.getBoundingClientRect()
			setVisible(
				bounds.bottom >= viewport.top - PAGE_OVERSCAN &&
					bounds.top <= viewport.bottom + PAGE_OVERSCAN
			)
		}
		measure()
		root.addEventListener("scroll", measure, { passive: true })
		window.addEventListener("resize", measure)
		return () => {
			root.removeEventListener("scroll", measure)
			window.removeEventListener("resize", measure)
		}
	}, [scrollRef])

	React.useEffect(() => {
		const canvas = canvasRef.current
		if (!visible || !width || !canvas) return
		let cancelled = false
		let page: PDFPageProxy | undefined
		let renderTask: RenderTask | undefined
		setStatus("loading")
		void (async () => {
			try {
				page = await pdf.getPage(pageNumber)
				if (cancelled) {
					page.cleanup()
					return
				}
				const base = page.getViewport({ scale: 1 })
				setRatio(base.width / base.height)
				const viewport = page.getViewport({ scale: width / base.width })
				const scale = Math.min(
					window.devicePixelRatio || 1,
					2,
					Math.sqrt(MAX_PAGE_PIXELS / (viewport.width * viewport.height))
				)
				canvas.width = Math.ceil(viewport.width * scale)
				canvas.height = Math.ceil(viewport.height * scale)
				const context = canvas.getContext("2d")
				if (!context) throw new Error("Canvas unavailable")
				renderTask = page.render({
					canvas,
					canvasContext: context,
					viewport,
					transform: [scale, 0, 0, scale, 0, 0],
				})
				await renderTask.promise
				if (!cancelled) setStatus("ready")
			} catch {
				if (!cancelled) setStatus("error")
			}
		})()
		return () => {
			cancelled = true
			renderTask?.cancel()
			canvas.width = 0
			canvas.height = 0
			if (renderTask) void renderTask.promise.catch(() => undefined).then(() => page?.cleanup())
			else page?.cleanup()
		}
	}, [pdf, pageNumber, visible, width])

	return (
		<div
			ref={pageRef}
			data-pdf-page={pageNumber}
			className="relative w-full overflow-hidden bg-white shadow-sm"
			style={{ aspectRatio: ratio }}
		>
			{visible ? (
				<canvas
					ref={canvasRef}
					role="img"
					aria-label={`Page ${pageNumber} of ${pdf.numPages}`}
					className={cn("absolute inset-0 size-full", status !== "ready" && "invisible")}
				/>
			) : null}
			{status === "error" ? (
				<p
					role="alert"
					className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-neutral-600"
				>
					Could not display page {pageNumber}.
				</p>
			) : status !== "ready" || !visible ? (
				<span className="absolute inset-0 flex items-center justify-center text-xs text-neutral-500">
					Page {pageNumber}
				</span>
			) : null}
		</div>
	)
}
