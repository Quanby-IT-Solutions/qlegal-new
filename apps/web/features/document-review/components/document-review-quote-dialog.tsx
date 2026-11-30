"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	sessionSignerDisplayNames,
	sessionUsesVideoMeeting,
	TOKEN_PHP_PER_TOKEN,
	type Appointment,
	type DocumentReviewRequest,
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
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { BookingQuotePaymentContent } from "@/features/appointments/components/booking-quote-payment-content"
import {
	ExternalPaidQuoteStatement,
	QuoteStatementOnlyNotice,
	WaivedNotarialFeeNotice,
} from "@/features/appointments/components/external-paid-quote-statement"
import {
	BillingArrangementClientNotice,
	QuoteClientNotice,
} from "@/features/appointments/components/quote-client-notice"
import {
	QuotePaymentCountdown,
	quotePaymentTimerPaused,
} from "@/features/appointments/components/quote-payment-countdown"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import { SessionQuotationBreakdown } from "@/features/tokens/components/session-quotation-breakdown"
import { buildClientQuoteQuotation } from "@/features/tokens/lib/client-quote-quotation"
import { splitDisplayedNotarialFee } from "@/features/tokens/lib/quotation-edst"
import { computeQuotationPesoPreview } from "@/features/tokens/lib/session-quotation-math"

import {
	useAcceptDocumentReviewQuoteMutation,
	useDeclineDocumentReviewQuoteMutation,
	useEnsureDocumentReviewQuoteAppointmentMutation,
} from "../api/document-review.hooks"
import { ConsultationScheduleSummary } from "./consultation-schedule-summary"
import { hybridSetupNeedsConfirmation, HybridSetupPanel } from "./hybrid-setup-panel"
import { QuoteLineSessionDetails } from "./quote-line-session-details"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface DocumentReviewQuoteDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
	/** Kept for TLPE return deep-links; payment is inline in this dialog. */
	openPaymentInitially?: boolean
}

function resolveQuoteTotalPhp(
	request: DocumentReviewRequest | null,
	quotedLines: { feePhp?: number | null }[]
): number {
	if (request?.quoteTotalPhp !== null && request?.quoteTotalPhp !== undefined) {
		const fromRequest = Number(request.quoteTotalPhp)
		if (Number.isFinite(fromRequest) && fromRequest >= 0) {
			return Math.floor(fromRequest)
		}
	}
	return quotedLines.reduce((sum, line) => {
		const fee = Number(line.feePhp)
		return sum + (Number.isFinite(fee) && fee >= 0 ? Math.floor(fee) : 0)
	}, 0)
}

export function DocumentReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onResponded,
}: DocumentReviewQuoteDialogProps) {
	const acceptQuote = useAcceptDocumentReviewQuoteMutation()
	const declineQuote = useDeclineDocumentReviewQuoteMutation()
	const ensureQuoteAppointment = useEnsureDocumentReviewQuoteAppointmentMutation()
	const [declineReason, setDeclineReason] = React.useState("")
	const [mode, setMode] = React.useState<"review" | "decline">("review")
	const [quoteAppointmentId, setQuoteAppointmentId] = React.useState<string | null>(null)
	const [paymentAppointment, setPaymentAppointment] = React.useState<Appointment | null>(null)
	const [selectedSlot, setSelectedSlot] = React.useState("")
	const ensureAttemptedForRef = React.useRef<string | null>(null)

	// Hybrid: the client confirms the signing setup before accepting or paying.
	const showHybridSetup = Boolean(
		request &&
		request.sessionMode === "hybrid" &&
		request.status === "quote_sent" &&
		!request.hybridSetupLockedAt &&
		(request.appointmentPurpose ?? "notarization") !== "consultation"
	)
	const serverNeedsHybridConfirm = hybridSetupNeedsConfirmation(request)
	const [hybridSetupConfirmed, setHybridSetupConfirmed] = React.useState(
		() => !serverNeedsHybridConfirm
	)
	/** Bumped to remount the setup panel so its checkbox unticks together with our flag. */
	const [hybridPanelKey, setHybridPanelKey] = React.useState(0)
	React.useEffect(() => {
		setHybridSetupConfirmed(!serverNeedsHybridConfirm)
	}, [serverNeedsHybridConfirm, request?.id])
	const hybridGateOpen = !showHybridSetup || hybridSetupConfirmed
	/** Ask the server to stamp the confirmation on accept / prepare when it has not yet. */
	const confirmHybridFlag = showHybridSetup && serverNeedsHybridConfirm && hybridSetupConfirmed
	const hybridConfirmInput = confirmHybridFlag ? { confirmHybridSetup: true } : {}
	/** The server only serves the payment screen once the confirmation is stamped. */
	const hybridPaymentReady = hybridGateOpen && !(showHybridSetup && serverNeedsHybridConfirm)

	const quotedLines = (request?.files ?? []).filter(
		file => !file.removedAt && !file.removedReason?.trim()
	)
	const removedLines = (request?.files ?? []).filter(file => Boolean(file.removedReason?.trim()))
	const quoteTotalPhp = resolveQuoteTotalPhp(request, quotedLines)
	const isBillingArrangement = request?.quotePaymentChannel === "billing_arrangement"
	const isWaivedQuote = request?.quotePaymentChannel === "waived"
	/** Platform collection — billing arrangement / waive never charge the client on-platform. */
	const feeRequired = quoteTotalPhp > 0 && !isBillingArrangement && !isWaivedQuote
	const externalPaidFeePhp =
		typeof request?.quoteExternalPaidFeePhp === "number" && request.quoteExternalPaidFeePhp > 0
			? request.quoteExternalPaidFeePhp
			: null
	const offeredSlots = request?.quoteProposedSlots ?? []
	const requiresSlot = offeredSlots.length > 0
	const slotReady = !requiresSlot || Boolean(selectedSlot)
	const canPreparePayment =
		open && mode === "review" && feeRequired && slotReady && hybridGateOpen && Boolean(request)
	const timerAppointmentId = quoteAppointmentId ?? request?.quoteAppointmentId ?? undefined
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(
		open && request?.status === "quote_sent" ? (timerAppointmentId ?? undefined) : undefined,
		{
			enabled: open && request?.status === "quote_sent" && Boolean(timerAppointmentId),
			pollWhileUnpaid: false,
		}
	)
	const aptQ = useAppointmentQuery(
		canPreparePayment ? (quoteAppointmentId ?? undefined) : undefined
	)
	const isVideoMeeting = request ? sessionUsesVideoMeeting(request.sessionMode) : false
	const showSigningDetails = request?.appointmentPurpose !== "consultation"
	const quotation = request
		? buildClientQuoteQuotation({
				notarialFeePhp: quoteTotalPhp,
				sessionMode: request.sessionMode,
				appointmentPurpose: request.appointmentPurpose,
				expectedSessionSignerCount: request.expectedSessionSignerCount,
				sessionSignerRoles: request.sessionSignerRoles,
				documentCount: quotedLines.length,
				durationMinutes: request.quoteDurationMinutes,
				clientRecordingRequested: request.clientRecordingRequested,
				enpRecordingRequested: request.enpRecordingRequested,
				uploadLimitMb: request.uploadLimitMb,
				files: quotedLines,
			})
		: null
	const quoteFees = splitDisplayedNotarialFee({
		inclusiveFeePhp: quotation?.notarialFeePhp ?? quoteTotalPhp,
		lines: quotedLines,
		includeEdst: showSigningDetails,
	})
	const quoteVatApplied = request?.quoteVatApplied ?? false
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
	const videoMeetingReadyLabel =
		request?.sessionMode === "hybrid" ? "your hybrid meeting is ready" : "your REN meeting is ready"
	const enpInitiated = request?.initiatedBy === "enp"
	const alreadyPaidCopy =
		isBillingArrangement || externalPaidFeePhp !== null
			? "This quote is on a billing arrangement. Nothing is due on the platform."
			: isWaivedQuote
				? "The notarial fee is waived. Nothing is due on the platform."
				: "Nothing is due on the platform, and this quote is not added to a monthly statement."
	const reviewDescription =
		enpInitiated && !requiresSlot
			? feeRequired
				? "Your notary prepared this document for you and sent the quote. Pay below to confirm your session."
				: `Your notary prepared this document for you. ${alreadyPaidCopy} Accept to confirm your session.`
			: requiresSlot
				? feeRequired
					? "Your notary reviewed your document, proposed fees, and offered meeting times. Choose a time, then pay below."
					: `Your notary reviewed your document and offered meeting times. ${alreadyPaidCopy} Choose a time, then accept.`
				: isVideoMeeting
					? feeRequired
						? "Your notary reviewed your document and proposed fees. Pay below to start the meeting immediately."
						: `Your notary reviewed your document. ${alreadyPaidCopy} Accept to start the meeting immediately.`
					: feeRequired
						? "Your notary reviewed your document and proposed fees. Pay below to confirm your visit."
						: `Your notary reviewed your document. ${alreadyPaidCopy} Accept to confirm your visit.`
	const meetingCardBody = requiresSlot
		? feeRequired
			? "Pick one of the times below. Your session is scheduled for that slot after payment."
			: "Pick one of the times below. Your session is scheduled for that slot when you accept."
		: isVideoMeeting
			? feeRequired
				? "Your encrypted meeting is created as soon as payment succeeds — no scheduling step."
				: "Your encrypted meeting is created as soon as you accept — no scheduling step."
			: feeRequired
				? "Your notary visit is confirmed as soon as payment succeeds — no scheduling step."
				: "Your notary visit is confirmed as soon as you accept — no scheduling step."

	React.useEffect(() => {
		if (!open) {
			setDeclineReason("")
			setMode("review")
			setQuoteAppointmentId(null)
			setPaymentAppointment(null)
			setSelectedSlot("")
			ensureAttemptedForRef.current = null
			return
		}
	}, [open])

	React.useEffect(() => {
		if (request?.quoteAppointmentId) {
			setQuoteAppointmentId(request.quoteAppointmentId)
		}
	}, [request?.quoteAppointmentId])

	React.useEffect(() => {
		if (!aptQ.data) return
		setPaymentAppointment(prev => {
			const next = aptQ.data as Appointment
			if (prev?.id === next.id && prev?.status === next.status) return prev
			return next
		})
	}, [aptQ.data])

	React.useEffect(() => {
		if (!canPreparePayment || !request) return
		const ensureKey = `${request.id}:${selectedSlot || "none"}:${confirmHybridFlag ? "confirm" : "-"}`
		if (ensureAttemptedForRef.current === ensureKey) return
		ensureAttemptedForRef.current = ensureKey

		let cancelled = false
		void (async () => {
			try {
				// An unconfirmed hybrid setup must be confirmed server-side before the payment screen.
				if (request.quoteAppointmentId && !requiresSlot && !confirmHybridFlag) {
					if (!cancelled) setQuoteAppointmentId(request.quoteAppointmentId)
					return
				}
				const result = await ensureQuoteAppointment.mutateAsync({
					id: request.id,
					...(selectedSlot ? { selectedSlot } : {}),
					...(confirmHybridFlag ? { confirmHybridSetup: true } : {}),
				})
				if (!cancelled) {
					setQuoteAppointmentId(result.appointmentId)
					setPaymentAppointment(null)
				}
			} catch (e) {
				if (!cancelled) {
					ensureAttemptedForRef.current = null
					if (confirmHybridFlag) {
						// The confirmation was not stamped: untick so the user can confirm again.
						setHybridSetupConfirmed(false)
						setHybridPanelKey(k => k + 1)
					}
					toast.error(getOrpcMutationErrorMessage(e, "Could not prepare payment."))
				}
			}
		})()
		return () => {
			cancelled = true
		}
	}, [
		canPreparePayment,
		request,
		selectedSlot,
		requiresSlot,
		ensureQuoteAppointment,
		confirmHybridFlag,
	])

	function handleAcceptZeroFee() {
		if (!request || acceptQuote.isPending) return
		if (requiresSlot && !selectedSlot) {
			toast.error("Select one of the notary's offered meeting times")
			return
		}
		if (!hybridGateOpen) {
			toast.error("Confirm the signing setup before accepting the quote.")
			return
		}
		acceptQuote.mutate(
			{ id: request.id, ...(selectedSlot ? { selectedSlot } : {}), ...hybridConfirmInput },
			{
				onSuccess: () => {
					toast.success(
						isVideoMeeting
							? `Quote accepted — ${videoMeetingReadyLabel}`
							: "Quote accepted — visit your notary for in-person signing"
					)
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	const acceptInFlightRef = React.useRef(false)

	const handlePaymentConfirmed = React.useCallback(() => {
		if (!request || acceptInFlightRef.current) return
		if (request.status === "approved") {
			toast.success(
				isVideoMeeting
					? `Payment confirmed — ${videoMeetingReadyLabel}`
					: "Payment confirmed — visit your notary for in-person signing"
			)
			onOpenChange(false)
			onResponded?.()
			return
		}
		acceptInFlightRef.current = true
		acceptQuote.mutate(
			{
				id: request.id,
				paymentMethod: "online",
				...(selectedSlot ? { selectedSlot } : {}),
				...(confirmHybridFlag ? { confirmHybridSetup: true } : {}),
			},
			{
				onSuccess: () => {
					toast.success(
						isVideoMeeting
							? `Payment confirmed — ${videoMeetingReadyLabel}`
							: "Payment confirmed — visit your notary for in-person signing"
					)
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
				onSettled: () => {
					acceptInFlightRef.current = false
				},
			}
		)
	}, [
		acceptQuote,
		confirmHybridFlag,
		isVideoMeeting,
		onOpenChange,
		onResponded,
		request,
		selectedSlot,
		videoMeetingReadyLabel,
	])

	function handleDecline(e: React.FormEvent) {
		e.preventDefault()
		if (!request || declineQuote.isPending) return
		const reason = declineReason.trim()
		if (!reason) {
			toast.error("Please provide a reason for declining")
			return
		}
		declineQuote.mutate(
			{ id: request.id, declineReason: reason },
			{
				onSuccess: () => {
					toast.success(
						request.initiatedBy === "enp"
							? "Quote declined — your notary has been notified"
							: "Quote declined — upload returned to the open pool for other notaries"
					)
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not decline quote"))
				},
			}
		)
	}

	const paymentApt =
		paymentAppointment ??
		(quoteAppointmentId && request
			? ({
					id: quoteAppointmentId,
					sessionMode: request.sessionMode,
					quoteTotalPhp,
				} as Appointment)
			: null)

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="flex max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<div className="shrink-0 space-y-1.5 border-b px-4 pt-4 pr-12 pb-3">
					<DialogHeader className="gap-1.5">
						<DialogTitle>
							{mode === "decline" ? "Decline quote" : "Review notary quote"}
						</DialogTitle>
						<DialogDescription>
							{mode === "decline"
								? "Tell your notary why you are declining this quote."
								: reviewDescription}
						</DialogDescription>
					</DialogHeader>
					{mode === "review" && request?.status === "quote_sent" ? (
						<QuotePaymentCountdown
							quoteSentAt={request.quoteSentAt}
							quoteExpiresAt={request.quoteExpiresAt}
							paused={quotePaymentTimerPaused(paymentStatusQ.data)}
						/>
					) : null}
				</div>

				{mode === "review" ? (
					<>
						<div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4">
							<div className="bg-muted/50 space-y-1 rounded-lg p-3 text-left text-sm">
								<p className="text-muted-foreground text-xs font-medium">
									{isVideoMeeting ? "Meeting" : "Visit"}
								</p>
								<p className="text-foreground leading-relaxed">{meetingCardBody}</p>
							</div>

							{request ? <ConsultationScheduleSummary request={request} viewer="client" /> : null}

							{request && request.clientTimeDecision !== "no_client_time" ? (
								<div className="bg-muted/50 space-y-1 rounded-lg p-3 text-left text-sm">
									<p className="text-muted-foreground text-xs font-medium">
										Scheduling confirmation
									</p>
									<p>
										{request.clientTimeDecision === "accept_client_time"
											? "The notary confirmed your suggested time."
											: "The notary proposed a different time for your review."}
									</p>
								</div>
							) : null}

							{requiresSlot ? (
								<div className="space-y-2">
									<p className="text-sm font-medium">Available times</p>
									<RadioGroup
										value={selectedSlot}
										onValueChange={value => setSelectedSlot(typeof value === "string" ? value : "")}
									>
										{offeredSlots.map(slot => (
											<label
												key={slot}
												className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"
											>
												<RadioGroupItem value={slot} />
												<span>{new Date(slot).toLocaleString()}</span>
											</label>
										))}
									</RadioGroup>
								</div>
							) : null}

							{quotedLines.length > 0 || removedLines.length > 0 ? (
								<ul className="space-y-2">
									{quotedLines.map(line => (
										<li key={line.fileObjectId} className="space-y-3 rounded-lg border p-3 text-sm">
											<div className="flex items-start justify-between gap-3">
												<div className="min-w-0 flex-1 space-y-2 text-left">
													<div>
														<p className="truncate font-medium">{line.displayName ?? "Document"}</p>
														<p className="text-muted-foreground text-xs">
															{line.notarizationType
																? (NOTARIZATION_TYPE_LABELS[line.notarizationType] ??
																	line.notarizationType)
																: "Notarial act"}
														</p>
													</div>
													<QuoteLineSessionDetails
														documentType={line.documentType}
														signingMode={line.signingMode ?? request?.signingMode}
														expectedSessionSignerCount={line.expectedSessionSignerCount}
														sessionSignerRoles={line.sessionSignerRoles}
														sessionSignerSlots={line.sessionSignerSlots}
														parties={line.clientSigningDetails?.parties}
														signerNames={
															request
																? sessionSignerDisplayNames({
																		slots: line.sessionSignerSlots?.length
																			? line.sessionSignerSlots
																			: (line.sessionSignerRoles ?? []).map(role => ({
																					role,
																					scheduledAt: "",
																				})),
																		signingMode: line.signingMode ?? request.signingMode ?? "live",
																		enpName: request.enpName,
																		clientName: request.clientName,
																		parties: line.clientSigningDetails?.parties,
																		hybridParticipantLabels:
																			request.sessionMode === "hybrid"
																				? (request.hybridParticipants ?? []).map(
																						participant => participant.email
																					)
																				: null,
																	})
																: undefined
														}
														showSigningDetails={showSigningDetails}
													/>
													{line.clientDocumentType &&
													line.clientDocumentType !== line.documentType ? (
														<p className="text-muted-foreground text-xs">
															Client suggested: {line.clientDocumentType}
														</p>
													) : null}
													{line.clientSigningMode && line.clientSigningMode !== line.signingMode ? (
														<p className="text-muted-foreground text-xs">
															Client suggested signing:{" "}
															{line.clientSigningMode === "pre_signed"
																? "Already signed"
																: "Sign live"}
														</p>
													) : null}
												</div>
												{isBillingArrangement ? null : (
													<p className="shrink-0 text-right font-medium tabular-nums">
														{formatPhp(line.feePhp ?? 0)}
													</p>
												)}
											</div>
											{isBillingArrangement ? null : (
												<EdstQuoteAttach
													count={line.edstCount ?? 0}
													stamps={
														Array.isArray(line.edstStamps) && line.edstStamps.length > 0
															? line.edstStamps.map(stamp => ({
																	amountPhp:
																		typeof stamp.amountPhp === "number"
																			? String(stamp.amountPhp)
																			: (stamp.amountPhp ?? ""),
																	atcCode: stamp.atcCode ?? "",
																}))
															: line.edstCount && line.edstCount > 0
																? [
																		{
																			amountPhp:
																				typeof line.edstAmountPhp === "number"
																					? String(line.edstAmountPhp)
																					: "",
																			atcCode: line.edstAtcCode ?? "",
																		},
																	]
																: []
													}
													documentType={line.documentType ?? line.displayName}
													feeWaived={(line.feePhp ?? 0) <= 0}
												/>
											)}
										</li>
									))}
									{removedLines.map(line => (
										<li
											key={line.fileObjectId}
											className="bg-muted/40 text-muted-foreground rounded-lg border p-3 text-sm opacity-70"
										>
											<p className="truncate font-medium line-through">
												{line.displayName ?? "Document"}
											</p>
											<p className="mt-1 text-xs">Removed — {line.removedReason}</p>
										</li>
									))}
								</ul>
							) : null}

							{request?.quoteMeetingAddress ? (
								<div className="bg-muted/50 space-y-1 rounded-lg p-3 text-left text-sm">
									<p className="text-muted-foreground text-xs font-medium">Meeting address</p>
									<p className="leading-relaxed whitespace-pre-wrap">
										{request.quoteMeetingAddress}
									</p>
								</div>
							) : null}

							{request?.quoteNotes ? (
								<div className="bg-muted/50 space-y-1 rounded-lg p-3 text-left text-sm">
									<p className="text-muted-foreground text-xs font-medium">Notary notes</p>
									<p className="leading-relaxed">{request.quoteNotes}</p>
								</div>
							) : null}

							{!feeRequired && externalPaidFeePhp === null && !isBillingArrangement ? (
								quoteTotalPhp === 0 || isWaivedQuote ? (
									<WaivedNotarialFeeNotice
										remarks={[
											request?.quoteFeeRemarks ?? "",
											...quotedLines.map(line => line.feeRemarks ?? ""),
										].filter(remark => remark.trim().length > 0)}
									/>
								) : (
									<QuoteStatementOnlyNotice />
								)
							) : null}

							{isBillingArrangement ? <BillingArrangementClientNotice /> : null}

							{!feeRequired && !isBillingArrangement && externalPaidFeePhp !== null ? (
								<ExternalPaidQuoteStatement
									lines={
										quotedLines.length > 0
											? quotedLines.map(line => ({
													label: line.displayName ?? line.documentType ?? "Document",
												}))
											: [{ label: "Consultation" }]
									}
									externalPaidFeePhp={externalPaidFeePhp}
									reference={request?.id ?? "quote"}
									clientName={request?.clientName}
									enpName={request?.enpName}
									issuedAt={request?.quoteSentAt}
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
							) : isBillingArrangement ? null : (
								<p className="text-left text-sm font-semibold tabular-nums">
									{isWaivedQuote
										? `Platform due: ${formatPhp(0)}`
										: `Total: ${formatPhp(quoteTotalPhp)}`}
								</p>
							)}

							{feeRequired ? (
								<QuoteClientNotice
									secretaryName={request?.quoteSecretaryName}
									secretaryPhone={request?.quoteSecretaryPhone}
									feeRequired={feeRequired && request?.quotePaymentChannel !== "cash"}
									enpName={request?.enpName}
									enpPolicy={request?.paymentCancellationPolicy}
								/>
							) : null}

							{request && showHybridSetup ? (
								<HybridSetupPanel
									key={hybridPanelKey}
									viewer="client"
									request={request}
									onConfirmedChange={setHybridSetupConfirmed}
								/>
							) : null}

							{!hybridGateOpen ? (
								<p className="text-muted-foreground text-sm">
									{feeRequired
										? "Confirm the signing setup above to continue to payment."
										: "Confirm the signing setup above to accept the quote."}
								</p>
							) : null}

							{feeRequired && requiresSlot && !selectedSlot ? (
								<p className="text-muted-foreground text-sm">
									Select a meeting time above to continue to payment.
								</p>
							) : null}

							{feeRequired && canPreparePayment && !(paymentApt && hybridPaymentReady) ? (
								<p className="text-muted-foreground text-sm">Preparing payment…</p>
							) : null}

							{feeRequired && paymentApt && hybridPaymentReady ? (
								<BookingQuotePaymentContent
									key={`${paymentApt.id}:${request?.hybridSetupConfirmedAt ?? "-"}:${paymentApt.quotePaymentChannel ?? "open"}`}
									appointment={paymentApt}
									enabled={open && mode === "review"}
									hideFeeBreakdown
									quoteFeeBasePhp={quoteFeeBasePhp}
									onConfirmed={handlePaymentConfirmed}
									idPrefix="review-quote-pay"
									onAcceptCash={() => {
										if (!request) return
										acceptQuote.mutate(
											{
												id: request.id,
												paymentMethod: "cash",
												...(selectedSlot ? { selectedSlot } : {}),
												...hybridConfirmInput,
											},
											{
												onSuccess: () => {
													toast.success(
														isVideoMeeting
															? "Quote accepted — pay your notary in cash"
															: "Quote accepted — pay your notary in cash at the session"
													)
													onOpenChange(false)
													onResponded?.()
												},
												onError: err => {
													toast.error(
														getOrpcMutationErrorMessage(err, "Could not accept quote")
													)
												},
											}
										)
									}}
								/>
							) : null}
						</div>

						<DialogFooter className="mx-0 mb-0 w-full shrink-0 flex-col-reverse gap-2 rounded-none sm:flex-row sm:justify-between">
							<Button type="button" variant="outline" onClick={() => setMode("decline")}>
								Decline
							</Button>
							{!feeRequired ? (
								<Button
									type="button"
									onClick={handleAcceptZeroFee}
									disabled={
										acceptQuote.isPending || (requiresSlot && !selectedSlot) || !hybridGateOpen
									}
								>
									{acceptQuote.isPending ? "Accepting…" : "Accept"}
								</Button>
							) : (
								<span className="text-muted-foreground self-center text-xs tabular-nums">
									Total {formatPhp(quotation?.show ? quotedClientTotalPhp : quoteTotalPhp)}
								</span>
							)}
						</DialogFooter>
					</>
				) : (
					<form onSubmit={handleDecline} className="flex min-h-0 flex-1 flex-col">
						<div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
							<div className="space-y-1.5">
								<Label htmlFor="decline-review-quote-reason">Reason</Label>
								<Textarea
									id="decline-review-quote-reason"
									value={declineReason}
									onChange={e => setDeclineReason(e.target.value)}
									rows={3}
									placeholder="e.g. Fee too high, timing no longer works…"
								/>
							</div>
						</div>
						<DialogFooter className="mx-0 mb-0 w-full shrink-0 flex-col-reverse gap-2 rounded-none sm:flex-row sm:justify-end">
							<Button type="button" variant="outline" onClick={() => setMode("review")}>
								Back
							</Button>
							<Button type="submit" variant="destructive" disabled={declineQuote.isPending}>
								{declineQuote.isPending ? "Declining…" : "Decline quote"}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	)
}
