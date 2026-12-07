"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, File02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	Appointment,
	AppointmentAttachment,
	ListMeetingDocumentSignersResult,
	MeetingPaymentStatus,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Spinner } from "@/core/components/ui/spinner"
import {
	useAppointmentAttachmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingPaymentStatusQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import { DocumentPreviewWithKycDialog } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { isInitiatedQsignAttachment } from "@/features/appointments/lib/attachment-signing-project-gate"
import { meetingDocumentDisplayName } from "@/features/appointments/lib/export-session-charges"
import { isMeetingNotarizedPdfLocked } from "@/features/appointments/lib/meeting-access"
import { useNotarizedPdfPrefetch } from "@/features/appointments/lib/use-notarized-pdf-prefetch"
import { env } from "@/env"

function documentSigningIsComplete(result: ListMeetingDocumentSignersResult | undefined): boolean {
	return (
		result?.doconchainDeclined !== true &&
		(result?.completed === true ||
			(result?.totalCount !== undefined &&
				result.totalCount > 0 &&
				result.signedCount === result.totalCount))
	)
}

function pdfName(name: string, suffix = ""): string {
	const base = name.toLowerCase().endsWith(".pdf") ? name.slice(0, -4) : name
	return `${base}${suffix}.pdf`
}

type AppointmentIenDocumentStateArgs = {
	appointmentId: string
	attachment: AppointmentAttachment
	index: number
	paymentStatus: MeetingPaymentStatus | undefined
	paymentStatusReady: boolean
	paymentStatusError: boolean
}

/**
 * One IEN session document as the client sees it: the original until signing completes,
 * then the password-protected notarized copy once payment allows and the PDF is ready.
 * Shared by the desktop card and the mobile documents sheet.
 */
export function useAppointmentIenDocumentState({
	appointmentId,
	attachment,
	index,
	paymentStatus,
	paymentStatusReady,
	paymentStatusError,
}: AppointmentIenDocumentStateArgs) {
	const signersQ = useListMeetingDocumentSignersQuery(appointmentId, attachment.fileObjectId, {
		pollWhileSigning: true,
	})
	useMeetingSigningUpdatedSync(appointmentId, attachment.fileObjectId)
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const qsignDocument = isInitiatedQsignAttachment(attachment)
	const hasDoconchainProject = Boolean(
		attachment.doconchainProjectUuid?.trim() || signersResult?.doconchainProjectUuid?.trim()
	)
	const isPreSigned =
		attachment.signingMode === "pre_signed" || signersResult?.signingMode === "pre_signed"
	const signingComplete = documentSigningIsComplete(signersResult)
	const notarizedPdfLocked =
		!paymentStatusReady || isMeetingNotarizedPdfLocked(paymentStatus, false)
	const notarizedPdfExpected =
		signingComplete &&
		(!isPreSigned || hasDoconchainProject || qsignDocument) &&
		!notarizedPdfLocked
	const notarizedPdfFetchable =
		notarizedPdfExpected &&
		(signersResult?.notarizedStoredInDb === true ||
			(qsignDocument && signersResult?.notarizedPdfReady === true))
	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const notarizedPdfUrl = `${apiBase}/v1/sessions/meetings/${encodeURIComponent(appointmentId)}/documents/${encodeURIComponent(attachment.fileObjectId)}/notarized-pdf`
	const notarizedPdfName = pdfName(meetingDocumentDisplayName(attachment, index), "-notarized")
	const {
		isReady: notarizedPdfReady,
		isLoading: notarizedPdfLoading,
		error: notarizedPdfError,
	} = useNotarizedPdfPrefetch(notarizedPdfUrl, notarizedPdfFetchable, signersQ.dataUpdatedAt)
	const showNotarizedDocument = notarizedPdfFetchable && notarizedPdfReady
	const documentName = meetingDocumentDisplayName(attachment, index)
	const password = signersResult?.documentPassword?.trim() || null
	const statusNote: { tone: "error" | "muted"; text: string } | null =
		signingComplete && paymentStatusError
			? {
					tone: "error",
					text: "Could not confirm payment eligibility for the notarized copy. Refresh this page to try again.",
				}
			: signingComplete && !paymentStatusReady
				? { tone: "muted", text: "Checking payment eligibility for the notarized copy…" }
				: signingComplete && notarizedPdfLocked
					? {
							tone: "muted",
							text: "The notarized copy is available after session payment is complete.",
						}
					: notarizedPdfLoading
						? { tone: "muted", text: "Preparing the notarized document…" }
						: notarizedPdfError
							? { tone: "error", text: notarizedPdfError }
							: null

	return {
		signersQ,
		signersResult,
		signingComplete,
		notarizedPdfLocked,
		notarizedPdfLoading,
		notarizedPdfError,
		notarizedPdfUrl,
		notarizedPdfName,
		showNotarizedDocument,
		documentName,
		password,
		statusNote,
	}
}

function AppointmentIenDocumentPreviewItem({
	appointmentId,
	attachment,
	index,
	paymentStatus,
	paymentStatusReady,
	paymentStatusError,
}: AppointmentIenDocumentStateArgs) {
	const {
		signersQ,
		signersResult,
		signingComplete,
		notarizedPdfLocked,
		notarizedPdfLoading,
		notarizedPdfError,
		notarizedPdfUrl,
		notarizedPdfName,
		showNotarizedDocument,
		documentName,
		password,
	} = useAppointmentIenDocumentState({
		appointmentId,
		attachment,
		index,
		paymentStatus,
		paymentStatusReady,
		paymentStatusError,
	})
	const [previewOpen, setPreviewOpen] = React.useState(false)
	const [previewNotarized, setPreviewNotarized] = React.useState(false)

	return (
		<div className="flex min-w-0 flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex min-w-0 items-start gap-3">
				<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
					<HugeiconsIcon icon={File02Icon} className="size-5" aria-hidden />
				</div>
				<div className="min-w-0 space-y-1">
					<p className="truncate text-sm font-medium" title={documentName}>
						{documentName}
					</p>
					<div className="flex flex-wrap items-center gap-2">
						{showNotarizedDocument ? (
							<Badge className="gap-1">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" aria-hidden />
								Notarized
							</Badge>
						) : signingComplete ? (
							<Badge variant="secondary">Final document preparing</Badge>
						) : (
							<Badge variant="outline">Session document</Badge>
						)}
						{showNotarizedDocument && password ? (
							<DocumentPasswordCopy password={password} />
						) : null}
					</div>
					{signingComplete && paymentStatusError ? (
						<p className="text-destructive text-xs">
							Could not confirm payment eligibility for the notarized copy. Refresh this page to try
							again.
						</p>
					) : signingComplete && !paymentStatusReady ? (
						<p className="text-muted-foreground text-xs">
							Checking payment eligibility for the notarized copy…
						</p>
					) : signingComplete && notarizedPdfLocked ? (
						<p className="text-muted-foreground text-xs">
							The notarized copy is available after session payment is complete.
						</p>
					) : notarizedPdfLoading ? (
						<p className="text-muted-foreground text-xs">Preparing the notarized document…</p>
					) : notarizedPdfError ? (
						<p className="text-destructive text-xs">{notarizedPdfError}</p>
					) : null}
				</div>
			</div>
			<Button
				type="button"
				variant={showNotarizedDocument ? "default" : "outline"}
				size="sm"
				className="shrink-0"
				disabled={signersQ.isPending && !signersResult}
				onClick={() => {
					setPreviewNotarized(showNotarizedDocument)
					setPreviewOpen(true)
				}}
			>
				{signersQ.isPending && !signersResult ? <Spinner className="mr-2" /> : null}
				{showNotarizedDocument ? "View notarized document" : "View document"}
			</Button>
			<DocumentPreviewWithKycDialog
				open={previewOpen}
				onOpenChange={setPreviewOpen}
				fileObjectId={previewNotarized ? undefined : attachment.fileObjectId}
				pdfSourceUrl={previewNotarized ? notarizedPdfUrl : undefined}
				downloadPdfSourceUrl={previewNotarized ? `${notarizedPdfUrl}?download=1` : undefined}
				downloadFilename={previewNotarized ? notarizedPdfName : documentName}
				displayName={previewNotarized ? notarizedPdfName : documentName}
				description={
					previewNotarized
						? "Review the password-protected notarized document."
						: "Review the document attached to this IEN session."
				}
				documentPassword={previewNotarized ? password : null}
			/>
		</div>
	)
}

/** Client-side IEN document access after signing, when the signer returns to the appointment. */
export function AppointmentIenDocumentPreviewCard({
	appointmentId,
	appointmentStatus,
}: {
	appointmentId: string
	appointmentStatus: Appointment["status"]
}) {
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId, {
		refetchIntervalMs: appointmentStatus === "in_session" ? 5_000 : false,
	})
	const paymentStatusQ = useMeetingPaymentStatusQuery(appointmentId)
	const attachments = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []

	if (attachmentsQ.isPending) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Session documents</CardTitle>
					<CardDescription>Documents for this IEN session.</CardDescription>
				</CardHeader>
				<CardContent className="text-muted-foreground flex items-center gap-2 text-sm">
					<Spinner className="size-4" />
					Loading documents…
				</CardContent>
			</Card>
		)
	}
	if (attachmentsQ.isError) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Session documents</CardTitle>
					<CardDescription>Documents for this IEN session.</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap items-center justify-between gap-3">
					<p className="text-destructive text-sm">Could not load this session’s documents.</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void attachmentsQ.refetch()}
					>
						Retry
					</Button>
				</CardContent>
			</Card>
		)
	}
	if (attachments.length === 0) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle>Session documents</CardTitle>
				<CardDescription>
					Open the session document here. The notarized copy replaces the original preview once it
					is ready.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid min-w-0 gap-3 lg:grid-cols-2">
				{attachments.map((attachment, index) => (
					<AppointmentIenDocumentPreviewItem
						key={attachment.fileObjectId}
						appointmentId={appointmentId}
						attachment={attachment}
						index={index}
						paymentStatus={paymentStatusQ.data as MeetingPaymentStatus | undefined}
						paymentStatusReady={paymentStatusQ.isSuccess}
						paymentStatusError={paymentStatusQ.isError}
					/>
				))}
			</CardContent>
		</Card>
	)
}
