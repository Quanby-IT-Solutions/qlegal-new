"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import {
	useListMeetingDocumentSignersQuery,
	useMeetingClientKycIdQuery,
	useMeetingEnpKycIdQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import {
	DocumentPreviewWithKycDialog,
	meetingKycImageContentUrl,
	type DocumentPreviewKycPanel,
} from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import {
	downloadNotarizedPdfFromApiUrl,
	fetchNotarizedPdfBlob,
	NOTARIZED_PDF_PROCESSING_MESSAGE,
	notifyNotarizedPdfOpenFailure,
} from "@/features/appointments/lib/open-notarized-pdf"
import { useNotarizedPdfViewCooldown } from "@/features/appointments/lib/use-notarized-pdf-view-cooldown"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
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

	/**
	 * Legacy pre-signed uploads (no DocOnChain seal) serve the original PDF. QSign pre-signed
	 * documents serve the sealed QSign package, so the copy below follows the provider.
	 */

	isPreSigned?: boolean

	/** Optional password from QuickSign project GET (fallback while signers poll). */
	documentPassword?: string | null
}

/**
 * View / Download / password state for one notarized QuickSign document, shared by the
 * desktop action block and the mobile notarized-document sheet. `previewDialog` must be
 * rendered by the caller.
 */
export function useQuicksignNotarizedPdf({
	quicksignProjectId,

	appointmentId,

	documentFileId,

	documentTitle,

	isPreSigned = false,

	documentPassword: documentPasswordProp = null,
}: Pick<
	QuicksignNotarizedPdfActionsProps,
	| "quicksignProjectId"
	| "appointmentId"
	| "documentFileId"
	| "documentTitle"
	| "isPreSigned"
	| "documentPassword"
>) {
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
	// Copy only: a QSign pre-signed document is delivered as the sealed QSign package.
	const servesOriginalUpload =
		isPreSigned &&
		(meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined)?.signingProvider !== "qsign"

	const profileQ = useAuthProfileMeQuery()
	const viewerRole = profileQ.data?.role ?? null

	const [downloading, setDownloading] = React.useState(false)
	const [previewOpen, setPreviewOpen] = React.useState(false)
	const notarizedView = useNotarizedPdfViewCooldown()
	const signers = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	const documentPassword = signers?.documentPassword?.trim() || documentPasswordProp?.trim() || null
	const sealedPdfStored = signers?.notarizedStoredInDb === true

	/** ENP/secretary review the client's ID; everyone else with a known role sees the notary ID. */
	const showClientKycInPreview =
		previewOpen && (viewerRole === "enp" || viewerRole === "secretary")
	const showEnpKycInPreview = previewOpen && viewerRole !== null && !showClientKycInPreview

	const enpKycQ = useMeetingEnpKycIdQuery(appointmentId, {
		enabled: showEnpKycInPreview,
	})
	const clientKycQ = useMeetingClientKycIdQuery(appointmentId, documentFileId, {
		enabled: showClientKycInPreview,
	})

	const previewKyc: DocumentPreviewKycPanel | null = showClientKycInPreview
		? {
				name: clientKycQ.data?.clientName?.trim() || "Client",
				governmentIdType: clientKycQ.data?.governmentIdType?.trim() || null,
				front: clientKycQ.data?.front
					? {
							url: meetingKycImageContentUrl(
								apiBase,
								appointmentId,
								"client",
								"front",
								documentFileId
							),
							contentType: clientKycQ.data.front.contentType,
						}
					: null,
				back: clientKycQ.data?.back
					? {
							url: meetingKycImageContentUrl(
								apiBase,
								appointmentId,
								"client",
								"back",
								documentFileId
							),
							contentType: clientKycQ.data.back.contentType,
						}
					: null,
				loading: clientKycQ.isLoading,
				error: clientKycQ.isError,
				emptyMessage: "No KYC ID image is on file for this client yet.",
				errorMessage: "Could not load the client’s KYC ID for this meeting.",
			}
		: showEnpKycInPreview
			? {
					name: enpKycQ.data?.enpName?.trim() || "Notary",
					governmentIdType: enpKycQ.data?.governmentIdType?.trim() || null,
					front: enpKycQ.data?.front
						? {
								url: meetingKycImageContentUrl(apiBase, appointmentId, "enp", "front"),
								contentType: enpKycQ.data.front.contentType,
							}
						: null,
					back: enpKycQ.data?.back
						? {
								url: meetingKycImageContentUrl(apiBase, appointmentId, "enp", "back"),
								contentType: enpKycQ.data.back.contentType,
							}
						: null,
					loading: enpKycQ.isLoading,
					error: enpKycQ.isError,
					emptyMessage: "No KYC ID image is on file for this notary yet.",
					errorMessage: "Could not load the notary’s KYC ID for this meeting.",
				}
			: null

	const previewDescription = isPreSigned
		? showClientKycInPreview
			? "Review the notarized document alongside the client’s government ID."
			: showEnpKycInPreview
				? "Review the notarized document alongside the notary’s government ID."
				: "Review the notarized document."
		: showClientKycInPreview
			? "Review the sealed notarized PDF alongside the client’s government ID."
			: showEnpKycInPreview
				? "Review the sealed notarized PDF alongside the notary’s government ID."
				: "Review the sealed notarized PDF with the electronic notarial certificate."

	const actionsBusy = notarizedView.pending || downloading

	async function handleViewNotarizedPdf() {
		await notarizedView.runView(async () => {
			await fetchNotarizedPdfBlob(notarizedViewHref, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
			setPreviewOpen(true)
		})
	}

	async function handleDownloadNotarizedPdf() {
		setDownloading(true)

		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName, {
				bypassCache: true,
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setDownloading(false)
		}
	}

	const previewDialog = (
		<DocumentPreviewWithKycDialog
			open={previewOpen}
			onOpenChange={setPreviewOpen}
			pdfSourceUrl={notarizedViewHref}
			downloadPdfSourceUrl={notarizedDownloadHref}
			downloadFilename={notarizedDownloadName}
			documentPassword={documentPassword}
			displayName={servesOriginalUpload ? docName : notarizedDownloadName}
			description={previewDescription}
			kyc={previewKyc}
			viewerHash="#view=FitH"
		/>
	)

	return {
		documentPassword,
		servesOriginalUpload,
		sealedPdfStored,
		actionsBusy,
		viewPending: notarizedView.pending,
		viewOnCooldown: notarizedView.onCooldown,
		downloading,
		view: handleViewNotarizedPdf,
		download: handleDownloadNotarizedPdf,
		previewDialog,
	}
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
	const {
		documentPassword,
		servesOriginalUpload,
		sealedPdfStored,
		actionsBusy,
		viewPending,
		viewOnCooldown,
		downloading,
		view: handleViewNotarizedPdf,
		download: handleDownloadNotarizedPdf,
		previewDialog,
	} = useQuicksignNotarizedPdf({
		quicksignProjectId,
		appointmentId,
		documentFileId,
		documentTitle,
		isPreSigned,
		documentPassword: documentPasswordProp,
	})

	return (
		<div className="space-y-2">
			<p className="text-xs font-medium text-green-600 dark:text-green-500">
				{!canAccessNotarized
					? isPreSigned
						? "Finishing session setup…"
						: "Syncing signature status…"
					: servesOriginalUpload
						? "Pre-signed document is ready — use View or Download."
						: !sealedPdfStored
							? NOTARIZED_PDF_PROCESSING_MESSAGE
							: "Your notarized document is ready — use View or Download."}
			</p>

			{canAccessNotarized ? (
				<>
					<DocumentPasswordCopy password={documentPassword} />
					{!servesOriginalUpload && !sealedPdfStored ? (
						<p className="text-muted-foreground text-xs leading-relaxed">
							You can also try View again shortly while it finishes processing.
						</p>
					) : null}
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							size="sm"
							title={
								servesOriginalUpload
									? "Open the pre-signed document uploaded by the principal"
									: "Sealed notarized PDF with electronic notarial certificate"
							}
							disabled={actionsBusy}
							onClick={() => void handleViewNotarizedPdf()}
						>
							{viewPending ? (
								<>
									<Spinner className="mr-1.5 size-3.5" />
									{viewOnCooldown ? "Pending…" : "Loading PDF…"}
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
							disabled={actionsBusy}
							onClick={() => void handleDownloadNotarizedPdf()}
						>
							{downloading ? "Downloading…" : "Download"}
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
				</>
			) : null}

			{previewDialog}
		</div>
	)
}
