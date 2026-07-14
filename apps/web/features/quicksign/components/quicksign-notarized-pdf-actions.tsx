"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { IntegratedBundleActions } from "@/features/document-verification/components/integrated-bundle-actions"
import {
	getIntegratedMeetingBundleUrl,
	getIntegratedQuicksignBundleUrl,
} from "@/features/document-verification/lib/verify-document-api"
import { useNotarizedViewReadyDelay } from "@/features/appointments/lib/use-notarized-view-ready-delay"
import { env } from "@/env"

interface QuicksignNotarizedPdfActionsProps {
	/** Prefer project-scoped URL for IEN review queues (one appointment per document). */

	quicksignProjectId?: string | null

	appointmentId: string

	documentFileId: string

	documentTitle: string

	registrySynced: boolean

	/** Registry act id when synced — reserved for deep links to the notarial book. */
	registryActId?: string | null

	/** When true, show View/Download for this document. */

	canAccessNotarized: boolean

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

	const integratedBundleViewHref = quicksignProjectId
		? getIntegratedQuicksignBundleUrl(quicksignProjectId)
		: getIntegratedMeetingBundleUrl(appointmentId, documentFileId)

	const integratedBundleDownloadHref = quicksignProjectId
		? getIntegratedQuicksignBundleUrl(quicksignProjectId, { download: true })
		: getIntegratedMeetingBundleUrl(appointmentId, documentFileId, { download: true })

	const docName = documentTitle.trim() || "document.pdf"

	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`

	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`

	const integratedBundleDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-integrated-notarized-bundle.pdf`

	const meetingSignersQ = useListMeetingDocumentSignersQuery(appointmentId, documentFileId, {
		pollWhileSigning: !isPreSigned,
	})

	const signersStatusLoading = meetingSignersQ.isPending && meetingSignersQ.data === undefined
	const [opening, setOpening] = React.useState(false)
	const signers = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	const notarizedPdfReady = signers?.notarizedPdfReady === true
	const waitForSealedPdf = canAccessNotarized && !isPreSigned && !notarizedPdfReady
	const { viewReady: sealDelayElapsed } = useNotarizedViewReadyDelay(waitForSealedPdf)
	const viewPreparing = waitForSealedPdf && !sealDelayElapsed

	const notarizedActionsBusy = opening || viewPreparing || signersStatusLoading

	async function handleViewNotarizedPdf() {
		setOpening(true)

		try {
			await viewNotarizedPdfFromApiUrl(notarizedViewHref, { bypassCache: true })
		} catch (e) {
			const message = notarizedPdfOpenErrorMessage(e)
			if (message) toast.error(message)
		} finally {
			setOpening(false)
		}
	}

	async function handleDownloadNotarizedPdf() {
		setOpening(true)

		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName, {
				bypassCache: true,
			})
		} catch (e) {
			const message = notarizedPdfOpenErrorMessage(e)
			if (message) toast.error(message)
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
					: isPreSigned
						? "Pre-signed document is ready — use View or Download."
						: viewPreparing
							? "Preparing notarial seal on the PDF…"
							: "Sealed notarized PDF is ready — use View or Download."}
			</p>

			{canAccessNotarized ? (
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						size="sm"
						title={
							isPreSigned
								? "Open the pre-signed document uploaded by the principal"
								: "Sealed notarized PDF with electronic notarial certificate"
						}
						disabled={isPreSigned ? opening : notarizedActionsBusy}
						onClick={() => void handleViewNotarizedPdf()}
					>
						{opening ? (
							<>
								<Spinner className="mr-1.5 size-3.5" />
								Loading PDF…
							</>
						) : viewPreparing ? (
							<>
								<Spinner className="mr-1.5 size-3.5" />
								Preparing seal…
							</>
						) : (
							"View"
						)}
					</Button>

					<Button
						type="button"
						variant="outline"
						size="sm"
						title="Download sealed notarized PDF"
						disabled={isPreSigned ? opening : notarizedActionsBusy}
						onClick={() => void handleDownloadNotarizedPdf()}
					>
						{opening ? "Downloading…" : viewPreparing ? "Preparing seal…" : "Download"}
					</Button>

					<IntegratedBundleActions
						viewHref={integratedBundleViewHref}
						downloadHref={integratedBundleDownloadHref}
						downloadName={integratedBundleDownloadName}
						disabled={isPreSigned ? opening : notarizedActionsBusy}
					/>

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
