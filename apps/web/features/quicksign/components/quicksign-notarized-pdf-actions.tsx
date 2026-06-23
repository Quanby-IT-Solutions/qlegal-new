"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	openNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { env } from "@/env"

interface QuicksignNotarizedPdfActionsProps {
	/** Prefer project-scoped URL for IEN review queues (one appointment per document). */
	quicksignProjectId?: string | null
	appointmentId: string
	documentFileId: string
	documentTitle: string
	registrySynced: boolean
	/** When true, show View/Download for this document. */
	canAccessNotarized: boolean
	/** When false, show preparing state while DocOnChain publishes the sealed PDF. */
	notarizedPdfReady?: boolean
	/** Pre-signed uploads use the original PDF instead of a DocOnChain sealed copy. */
	isPreSigned?: boolean
}

export function QuicksignNotarizedPdfActions({
	quicksignProjectId,
	appointmentId,
	documentFileId,
	documentTitle,
	registrySynced,
	canAccessNotarized,
	notarizedPdfReady = true,
	isPreSigned = false,
}: QuicksignNotarizedPdfActionsProps) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const meetingNotarizedPdfBase = `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${documentFileId}/notarized-pdf`
	const projectNotarizedPdfBase = quicksignProjectId
		? `${apiBase}/v1/quicksign/${quicksignProjectId}/notarized-pdf`
		: null
	const notarizedPdfBase = projectNotarizedPdfBase ?? meetingNotarizedPdfBase
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const docName = documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const [opening, setOpening] = React.useState(false)

	const preparingNotarized =
		canAccessNotarized && !notarizedPdfReady && !isPreSigned
	const canOpenNotarized = canAccessNotarized && (notarizedPdfReady || isPreSigned)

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
		<div className="space-y-2">
			<p className="text-xs font-medium text-green-600 dark:text-green-500">
				{!canAccessNotarized
					? isPreSigned
						? "Finishing session setup…"
						: "Syncing signature status…"
					: preparingNotarized
						? "Preparing sealed notarized PDF…"
						: isPreSigned
							? "Pre-signed document is ready — use View or Download."
							: "Sealed notarized PDF is ready — use View or Download."}
			</p>
			{canOpenNotarized ? (
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						size="sm"
						title={
							isPreSigned
								? "Open the pre-signed document uploaded by the principal"
								: "Sealed notarized PDF with electronic notarial certificate"
						}
						disabled={opening}
						onClick={() => void handleViewNotarizedPdf()}
					>
						{opening ? "Loading PDF…" : "View"}
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						title="Download sealed notarized PDF"
						disabled={opening}
						onClick={() => void handleDownloadNotarizedPdf()}
					>
						Download
					</Button>
					{registrySynced ? (
						<Link
							href={"/registry" as Route}
							className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
						>
							Open registry
						</Link>
					) : null}
				</div>
			) : null}
		</div>
	)
}
