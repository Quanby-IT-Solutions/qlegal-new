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
	/** When set (e.g. document review), billed accept uses this instead of appointment accept. */
	onAcceptBilled?: () => void
	/** True while `onAcceptBilled` is in flight. */
	acceptBilledPending?: boolean
	idPrefix?: string
	/** Hide server fee breakdown when quotation is already shown above. */
	hideFeeBreakdown?: boolean
	/** Notarial + Platform fee ₱ (unused for MDR; kept for call-site compatibility). */
	quoteFeeBasePhp?: number
	/** Client total shown on the Pay now button before payment status loads. */
	expectedAmountDuePhp?: number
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
	onAcceptBilled,
	acceptBilledPending,
	idPrefix = "quote-pay",
	hideFeeBreakdown = false,
	expectedAmountDuePhp,
	onOnlineFacilityPreviewChange,
}: BookingQuotePaymentContentProps) {
	const billingMode = appointment.quotePaymentChannel === "billing_arrangement"
	if (billingMode) {
		return (
			<BilledQuoteAcceptContent
				appointment={appointment}
				enabled={enabled}
				onConfirmed={onConfirmed}
				onBack={onBack}
				onAcceptBilled={onAcceptBilled}
				acceptBilledPending={acceptBilledPending}
			/>
		)
	}
	return (
		<PaidQuoteContent
			appointment={appointment}
			enabled={enabled}
			onConfirmed={onConfirmed}
			onBack={onBack}
			onAcceptCash={onAcceptCash}
			idPrefix={idPrefix}
			hideFeeBreakdown={hideFeeBreakdown}
			expectedAmountDuePhp={expectedAmountDuePhp}
			onOnlineFacilityPreviewChange={onOnlineFacilityPreviewChange}
		/>
	)
}

/** Billing arrangement quotes: accept now, the fee goes on the client's next statement. */
export function BilledQuoteAcceptContent({
	appointment,
	enabled = true,
	onConfirmed,
	onBack,
	onAcceptBilled,
	acceptBilledPending,
}: Pick<
	BookingQuotePaymentContentProps,
	"appointment" | "enabled" | "onConfirmed" | "onBack" | "onAcceptBilled" | "acceptBilledPending"
>) {
	const acceptQuote = useAcceptBookingQuoteMutation()
	const appointmentConfirmed = appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: enabled && !appointmentConfirmed,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const termsDays = paymentStatus?.billingArrangement?.termsDays
	const pending = onAcceptBilled ? Boolean(acceptBilledPending) : acceptQuote.isPending
	const totalPhp = paymentStatus?.totalFeePhp ?? appointment.quoteTotalPhp ?? 0

	function handleAcceptBilled() {
		if (onAcceptBilled) {
			onAcceptBilled()
			return
		}
		if (acceptQuote.isPending) return
		acceptQuote.mutate(
			{ id: appointment.id, paymentMethod: "billed" },
			{
				onSuccess: () => {
					toast.success("Quote accepted — added to your billing account")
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
			<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
				<p className="font-medium">Billed to your account</p>
				<p className="text-muted-foreground text-xs">
					This will be added to your billing account with {appointment.enpName || "your notary"}{" "}
					and appear on your next monthly statement
					{termsDays ? ` (due ${termsDays} days after it is issued)` : ""}. No payment is needed
					now.
				</p>
				{totalPhp > 0 ? (
					<p className="font-semibold">Amount billed: ₱{totalPhp.toLocaleString("en-PH")}</p>
				) : null}
			</div>
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
				{onBack ? (
					<Button type="button" variant="outline" onClick={onBack}>
						Back
					</Button>
				) : (
					<span />
				)}
				{appointmentConfirmed ? (
					<Button type="button" onClick={() => onConfirmed?.()}>
						Done
					</Button>
				) : (
					<Button type="button" onClick={handleAcceptBilled} disabled={pending}>
						{pending ? "Confirming…" : "Accept and bill my account"}
					</Button>
				)}
			</div>
		</div>
	)
}

function PaidQuoteContent({
	appointment,
	enabled = true,
	onConfirmed,
	onBack,
	onAcceptCash,
	idPrefix = "quote-pay",
	hideFeeBreakdown = false,
	expectedAmountDuePhp,
	onOnlineFacilityPreviewChange,
}: BookingQuotePaymentContentProps) {
	const isInPerson = appointment.sessionMode === "in_person"
	const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethodChoice>("online")
	const paidHandledRef = React.useRef(false)

	const acceptQuote = useAcceptBookingQuoteMutation()
	const aptQ = useAppointmentQuery(enabled ? appointment.id : undefined)
	const showOnlineFlow = !isInPerson || paymentMethod === "online"
	const appointmentConfirmed =
		aptQ.data?.status === "confirmed" || appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: enabled && showOnlineFlow && !appointmentConfirmed,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const quotePaid = paymentStatus?.paid ?? appointmentConfirmed
	const externalMode = Boolean(paymentStatus?.externalPayment)
	const einvoiceMode =
		!externalMode && Boolean(paymentStatus?.einvoiceEnabled || paymentStatus?.einvoice)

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
			{isInPerson ? (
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
								{externalMode ? "Pay your notary directly online" : "Pay online through the e-invoice"}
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

			{showOnlineFlow ? (
				<BookingQuotePaymentPanel
					appointmentId={appointment.id}
					enabled={enabled && showOnlineFlow}
					onPaid={handlePaid}
					hideFeeBreakdown={hideFeeBreakdown}
					expectedAmountDuePhp={expectedAmountDuePhp ?? appointment.quoteTotalPhp ?? 0}
				/>
			) : (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						You will pay your notary in cash at the in-person session. No online payment is required
						now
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
				{isInPerson && paymentMethod === "cash" ? (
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
				) : showOnlineFlow ? (
					<p className="text-muted-foreground self-center text-xs">
						{externalMode
							? "Upload your proof of payment so your notary can confirm"
							: "Pay the e-invoice sent to your email to confirm"}
					</p>
				) : null}
			</div>
		</div>
	)
}
