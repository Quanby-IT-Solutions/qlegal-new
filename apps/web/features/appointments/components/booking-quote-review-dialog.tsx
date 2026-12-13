"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import {
	TOKEN_PHP_PER_TOKEN,
	notarialFeeReasonDisplay,
	type Appointment,
	type AppointmentAttachment,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import { SessionQuotationBreakdown } from "@/features/tokens/components/session-quotation-breakdown"
import { buildClientQuoteQuotation } from "@/features/tokens/lib/client-quote-quotation"
import { splitDisplayedNotarialFee } from "@/features/tokens/lib/quotation-edst"
import { computeQuotationPesoPreview } from "@/features/tokens/lib/session-quotation-math"

import { BookingQuotePaymentContent } from "./booking-quote-payment-content"
import {
	ExternalPaidQuoteStatement,
	QuoteStatementOnlyNotice,
	WaivedNotarialFeeNotice,
} from "./external-paid-quote-statement"
import { BillingArrangementClientNotice, QuoteClientNotice } from "./quote-client-notice"
import { QuotePaymentCountdown, quotePaymentTimerPaused } from "./quote-payment-countdown"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function readQuoteLineEdstStamps(line: {
	edstCount?: number | null
	edstAmountPhp?: number | null
	edstAtcCode?: string | null
}): Array<{ amountPhp: string; atcCode: string }> {
	const maybeStamped = line as typeof line & {
		edstStamps?: ReadonlyArray<{ amountPhp?: number | string | null; atcCode?: string | null }>
	}
	if (Array.isArray(maybeStamped.edstStamps) && maybeStamped.edstStamps.length > 0) {
		return maybeStamped.edstStamps.map(stamp => ({
			amountPhp:
				typeof stamp.amountPhp === "number"
					? String(stamp.amountPhp)
					: (stamp.amountPhp ?? ""),
			atcCode: stamp.atcCode ?? "",
		}))
	}
	return line.edstCount && line.edstCount > 0
		? [
				{
					amountPhp: typeof line.edstAmountPhp === "number" ? String(line.edstAmountPhp) : "",
					atcCode: line.edstAtcCode ?? "",
				},
			]
		: []
}

interface BookingQuoteReviewDialogProps {
	appointment: Appointment | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
	/** Kept for TLPE return deep-links; payment is inline in this dialog. */
	openPaymentInitially?: boolean
}

function formatProposedMeeting(scheduledAt: string): string {
	try {
		return format(parseISO(scheduledAt), "MMM d, yyyy, h:mm a")
	} catch {
		return scheduledAt
	}
}

function resolveQuoteTotalPhp(
	appointment: Appointment | null | undefined,
	quotedLines: { feePhp?: number | null }[]
): number {
	const fromAppointment = appointment?.quoteTotalPhp
	if (typeof fromAppointment === "number" && fromAppointment > 0) {
		return Math.floor(fromAppointment)
	}
	let fromLines = 0
	for (const line of quotedLines) {
		if (typeof line.feePhp === "number" && line.feePhp > 0) {
			fromLines += Math.floor(line.feePhp)
		}
	}
	return fromLines
}

export function BookingQuoteReviewDialog({
	appointment,
	open,
	onOpenChange,
	onResponded,
}: BookingQuoteReviewDialogProps) {
	const profileQ = useAuthProfileMeQuery()
	const paymentsDisabled = profileQ.data?.paymentsModuleEnabled !== true
	const acceptQuote = useAcceptBookingQuoteMutation()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointment?.id, { enabled: open })
	const aptQ = useAppointmentQuery(open ? appointment?.id : undefined)
	const liveAppointment = (aptQ.data as Appointment | undefined) ?? appointment
	const canAcceptQuote = Boolean(
		profileQ.data?.id && liveAppointment?.clientId === profileQ.data.id
	)
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(
		open && liveAppointment?.status === "quote_sent" ? liveAppointment.id : undefined,
		{
			enabled: open && liveAppointment?.status === "quote_sent",
			pollWhileUnpaid: false,
		}
	)

	const attachments = attachmentsQ.data as AppointmentAttachment[] | undefined
	const quotedLines =
		attachments?.filter((att: AppointmentAttachment) => typeof att.feePhp === "number") ?? []

	const quoteTotalPhp = resolveQuoteTotalPhp(liveAppointment, quotedLines)
	const isBillingArrangement = liveAppointment?.quotePaymentChannel === "billing_arrangement"
	const isWaivedQuote = liveAppointment?.quotePaymentChannel === "waived"
	/** Platform collection — billing arrangement / waive never charge the client on-platform. */
	const feeRequired = quoteTotalPhp > 0 && !isBillingArrangement && !isWaivedQuote
	const externalPaidFeePhp =
		typeof liveAppointment?.quoteExternalPaidFeePhp === "number" &&
		liveAppointment.quoteExternalPaidFeePhp > 0
			? liveAppointment.quoteExternalPaidFeePhp
			: null
	const quotation = liveAppointment
		? buildClientQuoteQuotation({
				notarialFeePhp: quoteTotalPhp,
				sessionMode: liveAppointment.sessionMode,
				appointmentPurpose: liveAppointment.appointmentPurpose,
				expectedSessionSignerCount: liveAppointment.expectedSessionSignerCount,
				sessionSignerRoles: liveAppointment.sessionSignerRoles,
				documentCount: quotedLines.length,
				durationMinutes: liveAppointment.durationMinutes,
				clientRecordingRequested: liveAppointment.clientRecordingRequested,
				enpRecordingRequested: liveAppointment.enpRecordingRequested,
			})
		: null
	const quoteFees = splitDisplayedNotarialFee({
		inclusiveFeePhp: quotation?.notarialFeePhp ?? quoteTotalPhp,
		lines: quotedLines,
		includeEdst: (liveAppointment?.appointmentPurpose ?? "notarization") === "notarization",
	})
	const quoteVatApplied = liveAppointment?.quoteVatApplied ?? false
	const quotedClientTotalPhp = quotation
		? computeQuotationPesoPreview({
				notarialFeePhp: quotation.notarialFeePhp,
				qreditsConsumed: quotation.qreditsConsumed,
				onlineFacilityFeePhp: 0,
				vatApplicable: quoteVatApplied,
			}).totalPhp
		: quoteTotalPhp
	const quoteFeeBasePhp = quotation
		? quotation.notarialFeePhp + quotation.qreditsConsumed * TOKEN_PHP_PER_TOKEN
		: quoteTotalPhp
	const paymentAppointment =
		liveAppointment && appointment
			? {
					...liveAppointment,
					quoteTotalPhp: quoteTotalPhp > 0 ? quoteTotalPhp : liveAppointment.quoteTotalPhp,
				}
			: appointment

	function handleAcceptZeroFee() {
		if (!appointment || !canAcceptQuote || acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id },
			{
				onSuccess: () => {
					toast.success("Quote accepted — appointment confirmed")
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	function handlePaymentConfirmed() {
		onOpenChange(false)
		onResponded?.()
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<div className="shrink-0 space-y-1.5 border-b px-4 pt-4 pr-12 pb-3">
					<DialogHeader className="gap-1.5">
						<DialogTitle>Review notary quote</DialogTitle>
						<DialogDescription>
							{HIDE_SCHEDULE_TIMES
								? "Your notary reviewed your document and proposed the following fees."
								: "Your notary reviewed your document and proposed the following fees and meeting time."}{" "}
							To cancel, contact your notary — only they can withdraw this booking.
						</DialogDescription>
					</DialogHeader>
					{liveAppointment?.status === "quote_sent" ? (
						<QuotePaymentCountdown
							quoteSentAt={liveAppointment.quoteSentAt}
							quoteExpiresAt={liveAppointment.quoteExpiresAt}
							paused={quotePaymentTimerPaused(paymentStatusQ.data)}
						/>
					) : null}
				</div>

				<div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4">
					{!HIDE_SCHEDULE_TIMES && appointment?.scheduledAt ? (
						<div className="space-y-1">
							<p className="text-muted-foreground text-xs font-medium">Proposed meeting</p>
							<p className="text-sm font-medium">
								{formatProposedMeeting(appointment.scheduledAt)}
							</p>
						</div>
					) : null}

					{attachmentsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading quote…</p>
					) : (
						<ul className="space-y-2">
							{quotedLines.map(line => (
								<li key={line.fileObjectId} className="space-y-3 rounded-lg border p-3 text-sm">
									<div className="flex items-start justify-between gap-3">
										<div className="min-w-0">
											<p className="truncate font-medium">{line.documentName ?? "Document"}</p>
											<p className="text-muted-foreground text-xs">
												{line.documentType
													? (NOTARIZATION_TYPE_LABELS[
															line.documentType as keyof typeof NOTARIZATION_TYPE_LABELS
														] ?? line.documentType)
													: "Notarial act"}
											</p>
										</div>
										{isBillingArrangement ? null : (
											<p className="shrink-0 font-medium">{formatPhp(line.feePhp ?? 0)}</p>
										)}
									</div>
									{isBillingArrangement ? null : (
										<EdstQuoteAttach
											count={line.edstCount ?? 0}
											stamps={readQuoteLineEdstStamps(line)}
											documentType={line.documentName ?? line.documentType}
											feeWaived={(line.feePhp ?? 0) <= 0}
										/>
									)}
								</li>
							))}
						</ul>
					)}

					{appointment?.quoteNotes ? (
						<div className="bg-muted/50 rounded-lg p-3 text-sm">
							<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
							<p>{appointment.quoteNotes}</p>
						</div>
					) : null}

					{!feeRequired && externalPaidFeePhp === null && !isBillingArrangement ? (
						quoteTotalPhp === 0 || isWaivedQuote ? (
							<WaivedNotarialFeeNotice
								remarks={quotedLines
									.map(line => notarialFeeReasonDisplay(line.feeRemarks))
									.filter(Boolean)}
							/>
						) : (
							<QuoteStatementOnlyNotice />
						)
					) : null}

					{isBillingArrangement ? <BillingArrangementClientNotice /> : null}

					{!feeRequired && !isBillingArrangement && externalPaidFeePhp !== null ? (
						<ExternalPaidQuoteStatement
							lines={quotedLines.map(line => ({
								label: line.documentName ?? line.documentType ?? "Document",
							}))}
							externalPaidFeePhp={externalPaidFeePhp}
							reference={liveAppointment?.id ?? appointment?.id ?? "quote"}
							clientName={liveAppointment?.clientName}
							enpName={liveAppointment?.enpName}
							issuedAt={liveAppointment?.quoteSentAt}
						/>
					) : null}

					{quotation?.show && feeRequired ? (
						<SessionQuotationBreakdown
							audience="client"
							qreditLines={quotation.qreditLines}
							qreditsConsumed={quotation.qreditsConsumed}
							notarialFeePhp={quoteFees.serviceFeePhp}
							inclusiveNotarialFeePhp={quoteFees.inclusiveFeePhp}
							edstFeePhp={quoteFees.edstFeePhp}
							isEstimate={false}
							isConsultation={quotation.isConsultation}
							signerCountLabel={quotation.signerCountLabel}
							onlineFacilityFeePhp={0}
							onlineFacilityHint={null}
							showVat={quoteVatApplied}
						/>
					) : isBillingArrangement || attachmentsQ.isLoading ? null : (
						<p className="text-sm font-semibold">
							{isWaivedQuote
								? `Platform due: ${formatPhp(0)}`
								: `Total: ${formatPhp(quoteTotalPhp)}`}
						</p>
					)}

					{feeRequired ? (
						<QuoteClientNotice
							secretaryName={liveAppointment?.quoteSecretaryName ?? appointment?.quoteSecretaryName}
							secretaryPhone={
								liveAppointment?.quoteSecretaryPhone ?? appointment?.quoteSecretaryPhone
							}
							feeRequired={feeRequired}
							enpName={liveAppointment?.enpName ?? appointment?.enpName}
							enpPolicy={
								liveAppointment?.paymentCancellationPolicy ?? appointment?.paymentCancellationPolicy
							}
						/>
					) : null}

					{canAcceptQuote &&
					feeRequired &&
					paymentAppointment &&
					(!paymentsDisabled ||
						paymentAppointment.quotePaymentChannel === "cash" ||
						paymentAppointment.quotePaymentChannel === "paymongo" ||
						!paymentAppointment.quotePaymentChannel) ? (
						<BookingQuotePaymentContent
							appointment={paymentAppointment}
							enabled={open}
							hideFeeBreakdown
							quoteFeeBasePhp={quoteFeeBasePhp}
							onConfirmed={handlePaymentConfirmed}
							idPrefix="booking-quote-review"
						/>
					) : null}

					{canAcceptQuote &&
					feeRequired &&
					paymentsDisabled &&
					paymentAppointment?.quotePaymentChannel &&
					paymentAppointment.quotePaymentChannel !== "cash" &&
					paymentAppointment.quotePaymentChannel !== "paymongo" ? (
						<p className="text-muted-foreground text-sm">
							Online payment is coming soon. Total due:{" "}
							{formatPhp(quotation?.show ? quotedClientTotalPhp : quoteTotalPhp)}.
						</p>
					) : null}
				</div>

				{!feeRequired && canAcceptQuote ? (
					<DialogFooter className="mx-0 mb-0 w-full shrink-0 flex-col-reverse gap-2 rounded-none sm:flex-row sm:justify-end">
						<Button type="button" onClick={handleAcceptZeroFee} disabled={acceptQuote.isPending}>
							{acceptQuote.isPending ? "Accepting…" : "Accept"}
						</Button>
					</DialogFooter>
				) : null}
				{profileQ.data?.id && !canAcceptQuote ? (
					<DialogFooter className="mx-0 mb-0 w-full shrink-0 rounded-none sm:justify-end">
						<p className="text-muted-foreground text-sm">Only the client can accept this quote.</p>
					</DialogFooter>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
