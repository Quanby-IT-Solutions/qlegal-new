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
	appointmentId: string
	documentFileId: string
	documentTitle: string
	registrySynced: boolean
	/** All assigned signers have signed on DocOnChain / locally. */
	signingComplete: boolean
	/** DocOnChain has published the sealed notarized PDF (vault or project GET). */
	notarizedPdfReady?: boolean
	/** Pre-signed uploads use the original PDF instead of a DocOnChain sealed copy. */
	isPreSigned?: boolean
}

export function QuicksignNotarizedPdfActions({
	appointmentId,
	documentFileId,
	documentTitle,
	registrySynced,
	signingComplete,
	notarizedPdfReady = false,
	isPreSigned = false,
}: QuicksignNotarizedPdfActionsProps) {
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfBase = `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${documentFileId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const docName = documentTitle.trim() || "document.pdf"
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const [opening, setOpening] = React.useState(false)

	const preparingNotarized = signingComplete && !notarizedPdfReady
	const canViewOrDownload = notarizedPdfReady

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
			{preparingNotarized ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					All signatures are in. Waiting for DocOnChain to finish notarization and publish the sealed
					document — View and Download will appear here when ready (usually within a minute).
				</p>
			) : canViewOrDownload ? (
				<p className="text-xs font-medium text-green-600 dark:text-green-500">
					{isPreSigned
						? "Pre-signed document is ready — use View or Download."
						: "Sealed notarized PDF is ready — use View or Download."}
				</p>
			) : !signingComplete ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					{isPreSigned ? "Finishing session setup…" : "Syncing signature status…"}
				</p>
			) : null}
			{canViewOrDownload ? (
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
