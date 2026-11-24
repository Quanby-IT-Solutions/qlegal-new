"use client"

import * as React from "react"
import { toast } from "sonner"

import type { Appointment, BookingQuotePaymentStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptBookingQuoteMutation,
	useAppointmentQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"

import { BookingQuotePaymentPanel } from "./booking-quote-payment-panel"

type PaymentMethodChoice = "online" | "cash"

export interface BookingQuotePaymentContentProps {
	appointment: Appointment
	enabled?: boolean
	onConfirmed?: () => void
	onBack?: () => void
	/** When set (e.g. document review IEN), cash confirm uses this instead of appointment accept. */
	onAcceptCash?: () => void
	idPrefix?: string
	/** Hide server fee breakdown when quotation is already shown above. */
	hideFeeBreakdown?: boolean
	/** Notarial + Platform fee ₱ (unused for MDR; kept for call-site compatibility). */
	quoteFeeBasePhp?: number
	/**
	 * @deprecated Quote settlement is e-invoice only; always cleared to null.
	 */
	onOnlineFacilityPreviewChange?: (preview: null) => void
}

/** Inline payment UI for quote review (e-invoice, or cash for in-person sessions). */
export function BookingQuotePaymentContent({
	appointment,
	enabled = true,
	onConfirmed,
	onBack,
	onAcceptCash,
	idPrefix = "quote-pay",
	hideFeeBreakdown = false,
	onOnlineFacilityPreviewChange,
}: BookingQuotePaymentContentProps) {
	const isInPerson = appointment.sessionMode === "in_person"
	const cashQuote = appointment.quotePaymentChannel === "cash"
	const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethodChoice>("online")
	const paidHandledRef = React.useRef(false)

	const acceptQuote = useAcceptBookingQuoteMutation()
	const aptQ = useAppointmentQuery(enabled ? appointment.id : undefined)
	const showOnlineFlow = !cashQuote && (!isInPerson || paymentMethod === "online")
	const appointmentConfirmed =
		aptQ.data?.status === "confirmed" || appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: enabled && showOnlineFlow && !appointmentConfirmed,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const quotePaid = paymentStatus?.paid ?? appointmentConfirmed
	const externalMode = Boolean(paymentStatus?.externalPayment)
	const checkoutUrl = paymentStatus?.checkoutUrl?.trim() || ""
	const paymongoMode =
		!externalMode &&
		(paymentStatus?.paymentProvider === "paymongo" ||
			appointment.quotePaymentChannel === "paymongo" ||
			Boolean(checkoutUrl))
	const einvoiceMode =
		!externalMode &&
		!paymongoMode &&
		Boolean(paymentStatus?.einvoiceEnabled || paymentStatus?.einvoice?.paymentUrl)

	React.useEffect(() => {
		if (!enabled) {
			setPaymentMethod("online")
			paidHandledRef.current = false
		}
	}, [enabled])

	React.useEffect(() => {
		onOnlineFacilityPreviewChange?.(null)
	}, [enabled, onOnlineFacilityPreviewChange, showOnlineFlow])

	const handlePaid = React.useCallback(() => {
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		toast.success("Payment received — booking confirmed")
		onConfirmed?.()
	}, [onConfirmed])

	React.useEffect(() => {
		if (!enabled || !quotePaid || paidHandledRef.current) return
		handlePaid()
	}, [enabled, handlePaid, quotePaid])

	function handleAcceptCash() {
		if (onAcceptCash) {
			onAcceptCash()
			return
		}
		if (acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id, paymentMethod: "cash" },
			{
				onSuccess: () => {
					toast.success("Quote accepted — pay your notary in person at the session")
					onConfirmed?.()
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not accept quote"))
				},
			}
		)
	}

	return (
		<div className="space-y-4">
			{isInPerson && !cashQuote ? (
				<div className="space-y-2">
					<Label className="text-xs">Payment method</Label>
					<RadioGroup
						value={paymentMethod}
						onValueChange={v => setPaymentMethod(v as PaymentMethodChoice)}
						className="grid gap-2"
					>
						<div className="flex items-center gap-2 rounded-lg border p-3">
							<RadioGroupItem value="online" id={`${idPrefix}-online`} />
							<Label htmlFor={`${idPrefix}-online`} className="cursor-pointer font-normal">
								{externalMode
									? "Pay your notary directly online"
									: einvoiceMode
										? "Pay online through the e-invoice"
										: "Pay online"}
							</Label>
						</div>
						<div className="flex items-center gap-2 rounded-lg border p-3">
							<RadioGroupItem value="cash" id={`${idPrefix}-cash`} />
							<Label htmlFor={`${idPrefix}-cash`} className="cursor-pointer font-normal">
								Pay cash in person at the session
							</Label>
						</div>
					</RadioGroup>
				</div>
			) : null}

			{cashQuote ? (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						{isInPerson
							? "You will pay your notary in cash at the session. No online payment is required now."
							: "You will pay your notary in cash. No online payment is required now."}
					</p>
					{typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0 ? (
						<p className="font-semibold">
							Amount due in cash: ₱{appointment.quoteTotalPhp.toLocaleString("en-PH")}
						</p>
					) : null}
				</div>
			) : showOnlineFlow ? (
				<BookingQuotePaymentPanel
					isConsultation={appointment.appointmentPurpose === "consultation"}
					appointmentId={appointment.id}
					enabled={enabled && showOnlineFlow}
					onPaid={handlePaid}
					hideFeeBreakdown={hideFeeBreakdown}
				/>
			) : (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						You will pay your notary in cash at the session. No online payment is required now
						{einvoiceMode ? " — you do not need to pay the emailed e-invoice" : ""}.
					</p>
					{typeof appointment.quoteTotalPhp === "number" && appointment.quoteTotalPhp > 0 ? (
						<p className="font-semibold">
							Notarial fees due at session: ₱{appointment.quoteTotalPhp.toLocaleString("en-PH")}
						</p>
					) : null}
				</div>
			)}

			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
				{onBack ? (
					<Button type="button" variant="outline" onClick={onBack}>
						Back
					</Button>
				) : (
					<span />
				)}
				{cashQuote || (isInPerson && paymentMethod === "cash") ? (
					<Button
						type="button"
						onClick={handleAcceptCash}
						disabled={!onAcceptCash && acceptQuote.isPending}
					>
						{!onAcceptCash && acceptQuote.isPending ? "Confirming…" : "Confirm (pay cash)"}
					</Button>
				) : showOnlineFlow && quotePaid ? (
					<Button type="button" onClick={() => onConfirmed?.()}>
						Done
					</Button>
				) : showOnlineFlow && (externalMode || einvoiceMode || paymongoMode) ? (
					<p className="text-muted-foreground self-center text-xs">
						{externalMode
							? "Upload your proof of payment so your notary can confirm"
							: paymongoMode
								? checkoutUrl
									? "Pay with card in the PayMongo checkout window to confirm"
									: "Preparing card checkout…"
								: "Pay the e-invoice sent to your email to confirm"}
					</p>
				) : null}
			</div>
		</div>
	)
}
