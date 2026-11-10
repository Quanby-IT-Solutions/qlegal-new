"use client"

import * as React from "react"

import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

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
}: {
	blob: Blob
	password: string
	title: string
	className?: string
	onPageCount?: (pageCount: number) => void
}) {
	const containerRef = React.useRef<HTMLDivElement>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [loading, setLoading] = React.useState(true)

	React.useEffect(() => {
		let cancelled = false
		const container = containerRef.current
		if (!container) return

		container.replaceChildren()
		setLoading(true)
		setError(null)

		void (async () => {
			try {
				const pdfjs = await import("pdfjs-dist")
				pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
				const data = new Uint8Array(await blob.arrayBuffer())
				const loadingTask = pdfjs.getDocument({ data, password })
				const doc = await loadingTask.promise
				if (cancelled) {
					await loadingTask.destroy()
					return
				}
				onPageCount?.(doc.numPages)

				for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
					if (cancelled) break
					const page = await doc.getPage(pageNumber)
					const baseViewport = page.getViewport({ scale: 1 })
					const width = container.clientWidth || baseViewport.width
					const scale = Math.max(1, width / baseViewport.width)
					const viewport = page.getViewport({ scale })
					const canvas = document.createElement("canvas")
					canvas.width = Math.floor(viewport.width)
					canvas.height = Math.floor(viewport.height)
					canvas.className = "bg-background mx-auto mb-3 block max-w-full shadow-sm"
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
			container.replaceChildren()
		}
	}, [blob, onPageCount, password, title])

	return (
		<div className={cn("relative size-full min-h-[50vh] overflow-auto", className)}>
			{loading ? (
				<div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
					<Spinner className="size-8" />
				</div>
			) : null}
			{error ? (
				<div className="text-muted-foreground flex h-full min-h-[50vh] items-center justify-center px-6 text-center text-sm">
					{error}
				</div>
			) : (
				<div ref={containerRef} className="min-h-full p-3" />
			)}
		</div>
	)
}
