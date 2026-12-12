"use client"

import * as React from "react"
import { Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { PDFDocumentLoadingTask } from "pdfjs-dist"

import { cn } from "@/core/lib/utils"
import { fetchFileBlob } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

/**
 * Small first-page image of an uploaded PDF. Falls back to a PDF icon while loading,
 * and for password-protected or unreadable files.
 */
export function PdfFirstPageThumbnail({
	fileObjectId,
	className,
}: {
	fileObjectId: string
	className?: string
}) {
	const canvasRef = React.useRef<HTMLCanvasElement>(null)
	const [ready, setReady] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		let loadingTask: PDFDocumentLoadingTask | undefined
		setReady(false)
		void (async () => {
			try {
				const blob = await fetchFileBlob(fileObjectId)
				if (cancelled) return
				const data = new Uint8Array(await blob.arrayBuffer())
				const pdfjs = await import("pdfjs-dist")
				if (cancelled) return
				pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
				loadingTask = pdfjs.getDocument({ data })
				const pdf = await loadingTask.promise
				if (cancelled) return
				const page = await pdf.getPage(1)
				const canvas = canvasRef.current
				if (cancelled || !canvas) return
				const base = page.getViewport({ scale: 1 })
				const targetWidth = 96 * Math.min(window.devicePixelRatio || 1, 2)
				const viewport = page.getViewport({ scale: targetWidth / base.width })
				canvas.width = Math.ceil(viewport.width)
				canvas.height = Math.ceil(viewport.height)
				const context = canvas.getContext("2d")
				if (!context) return
				await page.render({ canvas, canvasContext: context, viewport }).promise
				page.cleanup()
				if (!cancelled) setReady(true)
			} catch {
				// Keep the icon fallback.
			}
		})()
		return () => {
			cancelled = true
			void loadingTask?.destroy().catch(() => undefined)
		}
	}, [fileObjectId])

	return (
		<div
			className={cn(
				"relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white",
				className
			)}
		>
			<canvas
				ref={canvasRef}
				aria-hidden
				className={cn("size-full object-cover object-top", !ready && "invisible")}
			/>
			{!ready ? (
				<HugeiconsIcon
					icon={Pdf01Icon}
					strokeWidth={1.6}
					className="text-muted-foreground absolute size-7"
					aria-hidden
				/>
			) : null}
		</div>
	)
}
