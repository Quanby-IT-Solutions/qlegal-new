"use client"

import * as React from "react"

import { Document, Page } from "@repo/signing-ui"

import { Skeleton } from "@/core/components/ui/skeleton"
import { QSIGN_PDF_WORKER_SRC } from "@/features/qsign-signing/lib/pdf-worker"

import { fetchRevisionPdf, RevisionPdfError } from "../api/notarized-revisions.hooks"

export type LoadedPdf =
	| { status: "loading" }
	| { status: "ready"; bytes: ArrayBuffer }
	| { status: "error"; message: string; httpStatus: number | null }

/** Fetch a revision PDF (backdrop, preview or version) once per URL. */
export function useRevisionPdf(url: string | null, reloadKey = 0): LoadedPdf {
	const [state, setState] = React.useState<LoadedPdf>({ status: "loading" })
	React.useEffect(() => {
		if (!url) return
		const controller = new AbortController()
		setState({ status: "loading" })
		fetchRevisionPdf(url, controller.signal)
			.then(bytes => setState({ status: "ready", bytes }))
			.catch((error: unknown) => {
				if (controller.signal.aborted) return
				setState({
					status: "error",
					message: error instanceof Error ? error.message : "The PDF could not be loaded.",
					httpStatus: error instanceof RevisionPdfError ? error.status : null,
				})
			})
		return () => controller.abort()
	}, [url, reloadKey])
	return state
}

/**
 * One react-pdf document over in-memory bytes. pdf.js detaches the buffer it is given, so it
 * gets its own copy (made once per load).
 */
export function RevisionPdfDocument({
	bytes,
	children,
	onPageCount,
}: {
	bytes: ArrayBuffer
	children: React.ReactNode
	onPageCount?: (count: number) => void
}) {
	const file = React.useMemo(() => bytes.slice(0), [bytes])
	return (
		<Document
			file={file}
			workerSrc={QSIGN_PDF_WORKER_SRC}
			loading={<Skeleton className="h-[60vh] w-full" />}
			error={
				<p className="text-sm text-red-700 dark:text-red-300">The PDF could not be displayed.</p>
			}
			onLoadSuccess={info => onPageCount?.(info.numPages)}
		>
			{children}
		</Document>
	)
}

/** A page drawn at `widthPx`, with `overlay` laid over it in the same box. */
export function RevisionPdfPage({
	pageNumber,
	widthPx,
	heightPx,
	label,
	overlay,
}: {
	pageNumber: number
	widthPx: number
	/** Omit to let the page size itself (preview). */
	heightPx?: number
	label: string
	overlay?: React.ReactNode
}) {
	return (
		<div
			className="relative mx-auto bg-white shadow-sm"
			style={{ width: widthPx, height: heightPx ?? "auto" }}
			role="group"
			aria-label={label}
		>
			<Page
				pageNumber={pageNumber}
				width={widthPx}
				renderTextLayer={false}
				renderAnnotationLayer={false}
				loading={<Skeleton className="h-full w-full" />}
			/>
			{overlay ? <div className="absolute inset-0">{overlay}</div> : null}
		</div>
	)
}
