"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	useListMeetingDocumentSignersQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { useNotarizedPdfPrefetch } from "@/features/appointments/lib/use-notarized-pdf-prefetch"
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

	/** Optional password from QuickSign project GET (fallback while signers poll). */
	documentPassword?: string | null
}

export function QuicksignNotarizedPdfActions({
	quicksignProjectId,

	appointmentId,

	documentFileId,

	documentTitle,

	registrySynced,

	canAccessNotarized,

	isPreSigned = false,

	documentPassword: documentPasswordProp = null,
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

	const meetingSignersQ = useListMeetingDocumentSignersQuery(appointmentId, documentFileId, {
		pollWhileSigning: !isPreSigned,
	})
	useMeetingSigningUpdatedSync(appointmentId, documentFileId)

	const signersStatusLoading = meetingSignersQ.isPending && meetingSignersQ.data === undefined
	const [opening, setOpening] = React.useState(false)
	const signers = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	const documentPassword = signers?.documentPassword?.trim() || documentPasswordProp?.trim() || null
	const sealedPdfStored = signers?.notarizedStoredInDb === true
	const notarizedPdfExpected = canAccessNotarized && !isPreSigned
	const notarizedPdfFetchable = notarizedPdfExpected && sealedPdfStored
	const { isReady: notarizedPdfViewable, error: notarizedPdfPrefetchError } =
		useNotarizedPdfPrefetch(notarizedPdfBase, notarizedPdfFetchable, meetingSignersQ.dataUpdatedAt)
	const viewPreparing =
		sealedPdfStored && notarizedPdfExpected && !notarizedPdfViewable && !notarizedPdfPrefetchError
	/** Signing done but the completed-webhook copy is not saved yet — a click would 425. */
	const waitingForSealedPdf = notarizedPdfExpected && !sealedPdfStored

	const notarizedActionsBusy = opening || viewPreparing || signersStatusLoading || waitingForSealedPdf

	async function handleViewNotarizedPdf() {
		setOpening(true)

		try {
			await viewNotarizedPdfFromApiUrl(notarizedViewHref, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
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
				maxAttempts: 1,
				timeoutMs: 45_000,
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
							: !sealedPdfStored
								? "Waiting for the sealed PDF."
								: viewPreparing
									? "Preparing notarial seal on the PDF…"
									: notarizedPdfPrefetchError
										? "Sealed notarized PDF could not be loaded — try View again."
										: "Sealed notarized PDF is ready — use View or Download."}
			</p>

			{canAccessNotarized ? (
				<>
					<DocumentPasswordCopy password={documentPassword} />
					{!isPreSigned && !sealedPdfStored ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							The sealed PDF is saved once from the completed webhook. View opens that copy.
						</p>
					) : null}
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
							) : waitingForSealedPdf ? (
								<>
									<Spinner className="mr-1.5 size-3.5" />
									Waiting for seal…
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
							{opening
								? "Downloading…"
								: viewPreparing
									? "Preparing seal…"
									: waitingForSealedPdf
										? "Waiting for seal…"
										: "Download"}
						</Button>

						{registrySynced ? (
							<Link
								href={"/registry" as Route}
								className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
							>
								Open notarial book
							</Link>
						) : null}
					</div>
					{notarizedPdfPrefetchError ? (
						<p className="text-destructive text-xs">{notarizedPdfPrefetchError}</p>
					) : null}
				</>
			) : null}
		</div>
	)
}
