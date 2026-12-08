"use client"

import type { Route } from "next"
import Link from "next/link"
import { format, parseISO } from "date-fns"

import {
	signerUsesIenSigningPath,
	type Appointment,
	type AppointmentAttachment,
} from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import { AppointmentRegistrationIntakeSection } from "@/features/appointments/components/appointment-registration-intake-section"
import { IenGuestSessionStatusCard } from "@/features/appointments/components/ien-guest-session-status-card"
import {
	appointmentStatusDisplayLabel,
	NOTARIZATION_TYPE_LABELS,
	SESSION_MODE_LABELS,
} from "@/features/appointments/lib/labels"
import { useBookingClientSessionEntry } from "@/features/appointments/lib/use-booking-client-session-entry"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { NextStepBanner } from "@/features/session-flow/components/next-step-banner"
import { clientAppointmentNextStep } from "@/features/session-flow/lib/next-step-guidance"
import { useSignedDocumentsQuery } from "@/features/signed/api/signed.hooks"

import { clientStatusFromAppointment, guestInviteJoinHref } from "../lib/client-transaction-rows"
import {
	notarizedDocumentLinkState,
	shouldReplaceOriginalDocumentRows,
} from "../lib/notarized-document-link"
import { transactionStart, transactionStatus } from "../lib/transaction-calendar"
import { StatusPill } from "./client-status-pill"
import { TransactionDocumentsSection } from "./transaction-documents-section"
import { TransactionStatusBadge } from "./transaction-status-badge"

function formatDateTime(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = parseISO(iso)
	return Number.isNaN(date.getTime()) ? null : format(date, "MMM d, yyyy · h:mm a")
}

/**
 * Everything about one transaction, without leaving Transactions.
 *
 * The full appointment page is the notary's workbench — start the session, invite signers,
 * cancel. This is the ledger view: who, when, how it was paid, and the documents.
 * A completed client notarization links to the Notarized page instead of the original upload.
 */
export function TransactionDetailsSheet({
	appointment,
	onOpenChange,
	viewerIsClient = false,
	notarizationComplete = null,
}: {
	appointment: Appointment | null
	onOpenChange: (open: boolean) => void
	/** SE-4: true when the viewer is the booking client; shows their next-step banner. */
	viewerIsClient?: boolean
	/** Linked upload finished notarization — same signal the transactions list uses for Completed. */
	notarizationComplete?: boolean | null
}) {
	const appointmentId = appointment?.id
	const detailQ = useAppointmentQuery(appointmentId)
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const current = detailQ.data ?? appointment

	return (
		<Sheet open={appointment !== null} onOpenChange={onOpenChange}>
			<SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-xl">
				{current ? (
					<TransactionDetailsBody
						appointment={current}
						attachments={(attachmentsQ.data ?? []) as AppointmentAttachment[]}
						attachmentsLoading={attachmentsQ.isLoading}
						attachmentsError={attachmentsQ.isError}
						viewerIsClient={viewerIsClient}
						notarizationComplete={notarizationComplete}
					/>
				) : null}
			</SheetContent>
		</Sheet>
	)
}

function TransactionDetailsBody({
	appointment,
	attachments,
	attachmentsLoading,
	attachmentsError,
	viewerIsClient,
	notarizationComplete,
}: {
	appointment: Appointment
	attachments: AppointmentAttachment[]
	attachmentsLoading: boolean
	attachmentsError: boolean
	viewerIsClient: boolean
	notarizationComplete: boolean | null
}) {
	const calendarStatus = transactionStatus(appointment, { notarizationComplete })
	const clientStatus = clientStatusFromAppointment(appointment, { notarizationComplete })
	const start = transactionStart(appointment)
	const end = start ? new Date(start.getTime() + appointment.durationMinutes * 60_000) : null
	const consultation = isConsultationOnlyPurpose(appointment.appointmentPurpose)
	const cancelled = appointment.status === "cancelled" || appointment.status === "declined"
	const replaceOriginals = shouldReplaceOriginalDocumentRows({
		viewerIsClient,
		viewerIsGuestInvitee: appointment.viewerIsGuestInvitee === true,
		viewerInviteRole: appointment.viewerInviteRole,
		appointmentPurpose: appointment.appointmentPurpose,
		clientStatus,
	})
	const sessionEntry = useBookingClientSessionEntry(appointment, viewerIsClient)
	const signedQ = useSignedDocumentsQuery(replaceOriginals)
	const notarizedLink = notarizedDocumentLinkState({
		replaceOriginals,
		appointmentId: appointment.id,
		signedDocuments:
			signedQ.isSuccess && Array.isArray(signedQ.data)
				? (signedQ.data as Array<{ appointmentId: string }>)
				: undefined,
	})

	const details: { label: string; value: string | null }[] = [
		{ label: consultation ? "Lawyer" : "Notary", value: appointment.enpName },
		{ label: "Client", value: appointment.clientName },
		{ label: "Service", value: consultation ? "Consultation" : "Notarization" },
		{ label: "Session", value: SESSION_MODE_LABELS[appointment.sessionMode] },
		{
			label: "Notarial act",
			value: consultation ? null : NOTARIZATION_TYPE_LABELS[appointment.notarizationType],
		},
		{
			label: "Booking status",
			value: appointmentStatusDisplayLabel(appointment),
		},
		{
			label: "Payment",
			value:
				appointment.quotePaymentChannel === "waived" ||
				appointment.bookingPaymentMethod === "waived"
					? "Free"
					: appointment.bookingPaymentMethod === "online"
						? "Online"
						: appointment.bookingPaymentMethod === "cash"
							? "Cash at the session"
							: null,
		},
		{
			label: "Quoted total",
			value:
				typeof appointment.quoteTotalPhp === "number"
					? `₱${appointment.quoteTotalPhp.toLocaleString("en-PH")}${appointment.quoteVatApplied ? " (VAT incl.)" : ""}`
					: null,
		},
		{ label: "Confirmed", value: formatDateTime(appointment.confirmedAt) },
		{ label: "Rescheduled", value: formatDateTime(appointment.rescheduledAt) },
		{ label: "Location", value: appointment.location },
		{
			label: "Cancelled by",
			value:
				cancelled && appointment.cancelledBy
					? appointment.cancelledBy === "enp"
						? "Notary"
						: "Client"
					: null,
		},
		{ label: "Reason", value: cancelled ? (appointment.declineReason ?? null) : null },
	]

	return (
		<>
			<SheetHeader className="space-y-3 border-b p-5 pr-12">
				<div className="flex flex-wrap items-center gap-2">
					{viewerIsClient ? (
						<StatusPill status={clientStatus} />
					) : calendarStatus ? (
						<TransactionStatusBadge status={calendarStatus} />
					) : null}
					{appointment.viewerIsGuestInvitee ? (
						<span className="bg-primary/10 text-primary inline-flex rounded-md px-2 py-0.5 text-xs font-medium">
							Invited to sign
							{appointment.viewerInviteRole === "principal"
								? " · Principal"
								: appointment.viewerInviteRole === "witness"
									? " · Witness"
									: ""}
						</span>
					) : null}
					{start && end ? (
						<span className="text-muted-foreground text-sm tabular-nums">
							{format(start, "EEE, MMM d, yyyy")} · {format(start, "h:mm a")} –{" "}
							{format(end, "h:mm a")}
						</span>
					) : null}
				</div>
				<SheetTitle className="text-xl leading-snug">{appointment.title}</SheetTitle>
				<SheetDescription className="sr-only">Transaction details</SheetDescription>
			</SheetHeader>

			<div className="flex-1 space-y-6 overflow-y-auto p-5">
				{viewerIsClient ? (
					<NextStepBanner
						step={clientAppointmentNextStep(appointment.status, {
							...appointment,
							notarizationComplete,
						})}
					/>
				) : null}
				{viewerIsClient && sessionEntry ? (
					<Link href={sessionEntry.href} className={cn(buttonVariants(), "w-full")}>
						Join session
					</Link>
				) : null}
				{appointment.viewerIsGuestInvitee
					? (() => {
							const ien = signerUsesIenSigningPath(
								appointment.sessionMode,
								appointment.viewerAppearanceMode
							)
							// In-person signers: the shared status card (sign / signature recorded /
							// notarization completed), so a finished signer is never sent back to sign.
							if (ien) return <IenGuestSessionStatusCard appointment={appointment} />
							const joinHref = guestInviteJoinHref(appointment)
							if (!joinHref) return null
							return (
								<div className="bg-primary/5 border-primary/15 rounded-xl border p-4">
									<p className="text-sm font-medium">
										You were invited to sign on this notarization.
									</p>
									<p className="text-muted-foreground mt-1 text-xs">
										{ien
											? "Open the signing page when it is your turn."
											: "Join the session lobby when the meeting is open."}
									</p>
									<Link
										href={joinHref as Route}
										className={cn(buttonVariants({ size: "sm" }), "mt-3")}
									>
										{ien ? "Open signing" : "Join session"}
									</Link>
								</div>
							)
						})()
					: null}
				<AppointmentRegistrationIntakeSection
					description={appointment.description}
					notes={appointment.notes}
				/>
				<section aria-labelledby="transaction-details-heading" className="space-y-3">
					<h3 id="transaction-details-heading" className="text-sm font-semibold">
						Details
					</h3>
					<dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
						{details
							.filter(d => d.value)
							.map(d => (
								<div key={d.label} className="min-w-0">
									<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										{d.label}
									</dt>
									<dd className="mt-0.5 text-sm break-words">{d.value}</dd>
								</div>
							))}
					</dl>
				</section>

				<TransactionDocumentsSection
					attachments={attachments}
					attachmentsLoading={attachmentsLoading}
					attachmentsError={attachmentsError}
					notarizedLink={notarizedLink}
				/>

				{appointment.status === "ended" && !appointment.viewerIsGuestInvitee ? (
					<section className="space-y-3">
						<h3 className="text-sm font-semibold">Receipt</h3>
						<AppointmentPaymentReceiptDisclosure
							isConsultation={appointment.appointmentPurpose === "consultation"}
							appointmentId={appointment.id}
							appointmentTitle={appointment.title}
							status={appointment.status}
							presentation="inline"
							billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
						/>
					</section>
				) : null}

				<p className="text-muted-foreground text-xs">
					Reference ID <span className="font-mono">{appointment.id}</span>
				</p>
			</div>
		</>
	)
}
