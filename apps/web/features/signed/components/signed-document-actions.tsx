"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	openNotarizedPdfFromApiUrl,
	prefetchNotarizedPdfBlob,
} from "@/features/appointments/lib/open-notarized-pdf"
import { env } from "@/env"

interface SignedDocumentActionsProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
}

export function SignedDocumentActions({
	appointmentId,
	documentFileId,
	documentTitle,
}: SignedDocumentActionsProps) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfBase = `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${documentFileId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const docName = documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const cachedNotarizedBlobUrlRef = React.useRef<string | null>(null)
	const [notarizedPdfOpening, setNotarizedPdfOpening] = React.useState(false)
	const [notarizedPdfPrefetching, setNotarizedPdfPrefetching] = React.useState(true)
	const [notarizedPdfReady, setNotarizedPdfReady] = React.useState(false)

	React.useEffect(() => {
		setNotarizedPdfPrefetching(true)
		setNotarizedPdfReady(false)
		const cancel = prefetchNotarizedPdfBlob(
			notarizedViewHref,
			blobUrl => {
				if (cachedNotarizedBlobUrlRef.current) {
					URL.revokeObjectURL(cachedNotarizedBlobUrlRef.current)
				}
				cachedNotarizedBlobUrlRef.current = blobUrl
				setNotarizedPdfReady(true)
				setNotarizedPdfPrefetching(false)
			},
			() => {
				setNotarizedPdfReady(false)
				setNotarizedPdfPrefetching(false)
			}
		)

		return () => {
			cancel()
			if (cachedNotarizedBlobUrlRef.current) {
				URL.revokeObjectURL(cachedNotarizedBlobUrlRef.current)
				cachedNotarizedBlobUrlRef.current = null
			}
		}
	}, [notarizedViewHref])

	async function handleViewNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await openNotarizedPdfFromApiUrl(notarizedViewHref, {
				cachedBlobUrl: cachedNotarizedBlobUrlRef.current,
			})
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	async function handleDownloadNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			{notarizedPdfPrefetching && !notarizedPdfReady ? (
				<span className="text-muted-foreground text-xs">Preparing notarized PDF…</span>
			) : null}
			<Button
				type="button"
				size="sm"
				title="Sealed notarized PDF from DocOnChain"
				disabled={notarizedPdfOpening}
				onClick={() => void handleViewNotarizedPdf()}
			>
				{notarizedPdfOpening ? "Loading…" : "View"}
			</Button>
			<Button
				type="button"
				variant="outline"
				size="sm"
				title="Sealed notarized PDF from DocOnChain"
				disabled={notarizedPdfOpening}
				onClick={() => void handleDownloadNotarizedPdf()}
			>
				Download
			</Button>
		</div>
	)
}
