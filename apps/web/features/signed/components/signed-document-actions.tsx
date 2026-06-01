"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	openNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { VerifyDocumentLink } from "@/features/document-verification/components/verify-document-link"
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

	const [opening, setOpening] = React.useState(false)

	async function handleViewNotarizedPdf() {
		setOpening(true)
		try {
			await openNotarizedPdfFromApiUrl(notarizedViewHref)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setOpening(false)
		}
	}

	async function handleDownloadNotarizedPdf() {
		setOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setOpening(false)
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button
				type="button"
				size="sm"
				title="Sealed notarized PDF from DocOnChain"
				disabled={opening}
				onClick={() => void handleViewNotarizedPdf()}
			>
				{opening ? "Loading PDF…" : "View"}
			</Button>
			<Button
				type="button"
				variant="outline"
				size="sm"
				title="Sealed notarized PDF from DocOnChain"
				disabled={opening}
				onClick={() => void handleDownloadNotarizedPdf()}
			>
				Download
			</Button>
			<VerifyDocumentLink variant="ghost" size="sm">
				Verify
			</VerifyDocumentLink>
		</div>
	)
}
