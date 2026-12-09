"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import {
	documentNotarizationModeLabel,
	quoteRequiresClientPayment,
	type Appointment,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { useDocumentReviewClientKycIdQuery } from "@/features/document-review/api/document-review.hooks"
import { ConsultationScheduleSummary } from "@/features/document-review/components/consultation-schedule-summary"
import { ContactDetailsCard } from "@/features/document-review/components/contact-details-card"
import {
	ENP_QUOTE_CANCEL_BUTTON,
	ENP_QUOTE_FOOTER_BUTTON,
	EnpClientIdCard,
	EnpDirectPaymentCard,
	EnpQuoteSentMobileDock,
	EnpQuoteSentStatusCard,
	EnpSessionDetailsCard,
	EnpSigningPartiesCards,
} from "@/features/document-review/components/mobile/enp-quote-sent-mobile"
import {
	canUploadReviewFileVersion,
	UploadReviewFileVersionButton,
} from "@/features/document-review/components/upload-review-file-version-button"
import { formatClientRequestedTime } from "@/features/document-review/lib/client-requested-time"
import { formatConsultationDurationLabel } from "@/features/document-review/lib/consultation-duration"
import {
	formatPhp,
	renRecordingSummary,
	requestTotalPhp,
} from "@/features/document-review/lib/enp-quote-sent-summary"

import { AppointmentRegistrationIntakeSection } from "../appointment-registration-intake-section"
import {
	enpCanCancelAppointment,
	EnpCancelAppointmentButton,
} from "../enp-cancel-appointment-button"
import { QuotePaymentCountdown, quotePaymentTimerPaused } from "../quote-payment-countdown"

/*
 * Mobile (< md) ENP /appointments/[id] view while the quote is out. Same approved design as
 * the upload page (status card, Direct payment, parties, session details, Client ID, Contact
 * details, Documents sheet, QChat button, pinned footer and proof sheet), fed by the appointment
 * and its linked document review. Desktop and every other viewer keep the existing page.
 */
export function EnpQuoteSentAppointmentMobile({
	appointment,
	request,
	statusLabel,
	paymentStatus,
	enpPhone,
	enpEmail,
	showChat,
	onOpenChat,
	onCancelled,
}: {
	appointment: Appointment
	/** The review linked to this appointment (its documents, parties and client ID). */
	request: DocumentReviewRequest
	statusLabel: string
	paymentStatus: BookingQuotePaymentStatus | undefined
	enpPhone?: string | null
	enpEmail?: string | null
	showChat: boolean
	onOpenChat: () => void
	onCancelled: () => void
}) {
	const proofSubmitted = paymentStatus?.externalPayment?.proofStatus === "submitted"
	const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
	const modeLabel = isConsultation
		? null
		: (documentNotarizationModeLabel(
				request.files.find(
					file => !file.removedReason?.trim() && file.clientSigningDetails?.notarizationMode
				)?.clientSigningDetails?.notarizationMode
			) ?? documentNotarizationModeLabel(request.sessionMode))
	const totalPhp = requestTotalPhp(request)
	const durationLabel =
		isConsultation &&
		typeof request.quoteDurationMinutes === "number" &&
		request.quoteDurationMinutes > 0
			? formatConsultationDurationLabel(request.quoteDurationMinutes)
			: null
	const activeFiles = request.files.filter(file => !file.removedReason?.trim() && !file.removedAt)
	const kycQ = useDocumentReviewClientKycIdQuery(request.id, activeFiles[0]?.fileObjectId)
	const sheetDocuments = activeFiles.map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName ?? "Document",
		sizeBytes: file.sizeBytes,
		mimeType: file.mimeType,
	}))
	const canUploadVersions = canUploadReviewFileVersion(request, "assigned-enp")
	const uploadClosedReason = request.notarizationComplete
		? "The session has finished"
		: request.files.some(file => file.signingLocked)
			? "The document was already sent for signing"
			: null
	const versionDisabledReason = canUploadVersions
		? (uploadClosedReason ?? undefined)
		: "Available after the client has paid the quote"
	const kycRecord = kycQ.data
	const kyc = {
		name: kycRecord?.clientName?.trim() || request.clientName,
		governmentIdType: kycRecord?.governmentIdType?.trim() || null,
		front: kycRecord?.front
			? { url: kycRecord.front.url, contentType: kycRecord.front.contentType }
			: null,
		back: kycRecord?.back
			? { url: kycRecord.back.url, contentType: kycRecord.back.contentType }
			: null,
		loading: kycQ.isLoading,
		error: kycQ.isError,
		emptyMessage: "No KYC ID image is on file for this client yet.",
		errorMessage: "Could not load the client’s KYC ID for this review.",
	}
	const downloadFile = activeFiles[0] ?? null
	const paymentNotice = quoteRequiresClientPayment({
		quotePaymentChannel: appointment.quotePaymentChannel,
		quoteExternalPaidFeePhp: appointment.quoteExternalPaidFeePhp,
		quoteTotalPhp: appointment.quoteTotalPhp ?? 0,
	})
		? { appointmentId: appointment.id, quoteExpiresAt: appointment.quoteExpiresAt }
		: null
	const hasIntake = Boolean(appointment.description?.trim() || appointment.notes?.trim())

	return (
		<div className="space-y-3" data-testid="enp-quote-sent-appointment-mobile">
			<Link
				href={"/appointments" as Route}
				className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 w-fit")}
			>
				Back to appointments
			</Link>
			<h1 className="sr-only">{appointment.title}</h1>
			<EnpQuoteSentStatusCard
				code={appointment.title}
				statusLabel={statusLabel}
				clientName={appointment.clientName}
				proofSubmitted={proofSubmitted}
			/>
			<EnpDirectPaymentCard appointmentId={appointment.id} />
			{appointment.quoteExpiresAt ? (
				<QuotePaymentCountdown
					className="min-w-0"
					quoteSentAt={appointment.quoteSentAt}
					quoteExpiresAt={appointment.quoteExpiresAt}
					paused={quotePaymentTimerPaused(paymentStatus)}
				/>
			) : null}
			<EnpSigningPartiesCards request={request} fallbackModeLabel={modeLabel} />
			<EnpSessionDetailsCard
				requestedLabel={
					!HIDE_SCHEDULE_TIMES && request.proposedSlots[0]
						? formatClientRequestedTime(request.proposedSlots[0])
						: null
				}
				quoteLabel={
					request.quoteSentAt
						? totalPhp
							? formatPhp(totalPhp)
							: typeof request.quoteExternalPaidFeePhp === "number" &&
								  request.quoteExternalPaidFeePhp > 0
								? `Billing arrangement · ${formatPhp(request.quoteExternalPaidFeePhp)}`
								: "No notarial fee"
						: null
				}
				recordingLabel={renRecordingSummary(request)}
				meetingAddress={request.quoteMeetingAddress}
				durationLabel={durationLabel}
			>
				<ConsultationScheduleSummary request={request} viewer="enp" />
			</EnpSessionDetailsCard>
			<EnpClientIdCard
				kyc={kyc}
				document={
					downloadFile
						? {
								fileObjectId: downloadFile.fileObjectId,
								displayName: downloadFile.displayName ?? "Document",
							}
						: null
				}
			/>
			{hasIntake ? (
				<section
					aria-label="Booking details"
					className="bg-card rounded-2xl border p-3.5 shadow-xs"
				>
					<AppointmentRegistrationIntakeSection
						description={appointment.description}
						notes={appointment.notes}
					/>
				</section>
			) : null}
			{sheetDocuments.length === 0 ? (
				<section
					aria-label="Documents"
					className="bg-card flex items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-xs"
				>
					<h2 className="text-[15px] font-semibold">Documents</h2>
					<UploadReviewFileVersionButton
						request={request}
						documents={request.files.map(file => ({
							documentKey: file.documentKey ?? file.fileObjectId,
							displayName: file.displayName,
						}))}
						viewer="assigned-enp"
						disabledReason={versionDisabledReason}
						className="h-11 shrink-0 px-4 text-sm"
					/>
				</section>
			) : null}
			<ContactDetailsCard
				request={request}
				enpPhone={enpPhone}
				enpEmail={enpEmail}
				enpRoleLabel={isConsultation ? "Lawyer" : "ENP"}
				accordion
			/>
			<EnpQuoteSentMobileDock
				request={request}
				documents={sheetDocuments}
				uploadViewer="assigned-enp"
				canUploadVersions={canUploadVersions}
				uploadClosedReason={uploadClosedReason}
				chatPeerId={appointment.clientId ?? null}
				showChat={showChat}
				onOpenChat={onOpenChat}
				showCancel={false}
				cancelAction={
					enpCanCancelAppointment(appointment) ? (
						<EnpCancelAppointmentButton
							appointment={appointment}
							label="Cancel quote"
							variant="outline"
							size="default"
							className={cn(ENP_QUOTE_FOOTER_BUTTON, ENP_QUOTE_CANCEL_BUTTON)}
							onCancelled={onCancelled}
						/>
					) : undefined
				}
				paymentNotice={paymentNotice}
				proofAppointmentId={appointment.id}
				proofSubmitted={proofSubmitted}
			/>
		</div>
	)
}
