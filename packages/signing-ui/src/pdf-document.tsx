"use client"

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"

import { DEFAULT_PDF_WORKER_SRC } from "./pdf-worker.js"

export { DEFAULT_PDF_WORKER_SRC }

export type PdfDocumentProps = {
	file?: string | ArrayBuffer | null
	children?: ReactNode
	onLoadSuccess?: (info: { numPages: number }) => void
	onLoadError?: (error: Error) => void
	error?: ReactNode
	loading?: ReactNode
	/** Overrides {@link DEFAULT_PDF_WORKER_SRC} for this document. */
	workerSrc?: string
	className?: string
}

export type PdfPageLoadInfo = {
	width: number
	height: number
	originalWidth?: number
	originalHeight?: number
}

export type PdfPageProps = {
	pageNumber?: number
	scale?: number
	width?: number
	rotate?: number
	renderTextLayer?: boolean
	renderAnnotationLayer?: boolean
	className?: string
	loading?: ReactNode
	onLoadSuccess?: (page: PdfPageLoadInfo) => void
	onRenderSuccess?: () => void
}

type PdfModule = {
	pdfjs: { GlobalWorkerOptions: { workerSrc: string } }
	Document: ComponentType<PdfDocumentProps>
	Page: ComponentType<PdfPageProps>
}

/**
 * react-pdf's `Document`, loaded in the browser.
 *
 * No Next.js loader: the host decides when this component mounts. The worker
 * is set from `workerSrc` before the document renders.
 */
export function Document({
	workerSrc = DEFAULT_PDF_WORKER_SRC,
	loading,
	onLoadError,
	...props
}: PdfDocumentProps) {
	const [Ready, setReady] = useState<ComponentType<PdfDocumentProps> | null>(null)
	const [failed, setFailed] = useState<Error | null>(null)
	const onLoadErrorRef = useRef(onLoadError)
	onLoadErrorRef.current = onLoadError

	useEffect(() => {
		let cancelled = false
		void import("react-pdf")
			.then(loaded => {
				const mod = loaded as PdfModule
				mod.pdfjs.GlobalWorkerOptions.workerSrc = workerSrc
				if (!cancelled) setReady(() => mod.Document)
			})
			.catch((error: unknown) => {
				const wrapped = error instanceof Error ? error : new Error("Could not load the PDF viewer")
				if (!cancelled) {
					setFailed(wrapped)
					onLoadErrorRef.current?.(wrapped)
				}
			})
		return () => {
			cancelled = true
		}
	}, [workerSrc])

	if (failed) {
		return props.error ?? null
	}
	if (!Ready) {
		return (
			loading ?? (
				<div className="flex h-96 items-center justify-center">
					<div className="text-center">
						<div className="border-primary mx-auto mb-2 size-8 animate-spin rounded-full border-b-2" />
						<p>Loading PDF viewer...</p>
					</div>
				</div>
			)
		)
	}
	return <Ready {...props} onLoadError={onLoadError} />
}

export function Page(props: PdfPageProps) {
	const [Ready, setReady] = useState<ComponentType<PdfPageProps> | null>(null)
	useEffect(() => {
		let cancelled = false
		void import("react-pdf").then(loaded => {
			const mod = loaded as PdfModule
			if (!cancelled) setReady(() => mod.Page)
		})
		return () => {
			cancelled = true
		}
	}, [])
	if (!Ready) return null
	return <Ready {...props} />
}
