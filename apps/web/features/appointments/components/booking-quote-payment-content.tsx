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

type PaymentMethodChoice = "wallet" | "cash"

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
	 * @deprecated Quote settlement is wallet-only; always cleared to null.
	 */
	onOnlineFacilityPreviewChange?: (preview: null) => void
}

/** Inline payment UI for quote review (wallet or cash — no nested AltPayNet checkout). */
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
	const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethodChoice>("wallet")
	const paidHandledRef = React.useRef(false)

	const acceptQuote = useAcceptBookingQuoteMutation()
	const aptQ = useAppointmentQuery(enabled ? appointment.id : undefined)
	const showWalletFlow = !isInPerson || paymentMethod === "wallet"
	const appointmentConfirmed =
		aptQ.data?.status === "confirmed" || appointment.status === "confirmed"
	const paymentStatusQ = useBookingQuotePaymentStatusQuery(appointment.id, {
		enabled: enabled && showWalletFlow && !appointmentConfirmed,
	})
	const paymentStatus = paymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const quotePaid = paymentStatus?.paid ?? appointmentConfirmed
	const einvoiceMode = Boolean(paymentStatus?.einvoiceEnabled || paymentStatus?.einvoice)

	React.useEffect(() => {
		if (!enabled) {
			setPaymentMethod("wallet")
			paidHandledRef.current = false
		}
	}, [enabled])

	React.useEffect(() => {
		onOnlineFacilityPreviewChange?.(null)
	}, [enabled, onOnlineFacilityPreviewChange, showWalletFlow])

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
							<RadioGroupItem value="wallet" id={`${idPrefix}-wallet`} />
							<Label htmlFor={`${idPrefix}-wallet`} className="cursor-pointer font-normal">
								{einvoiceMode ? "Pay online through the e-invoice" : "Pay with wallet"}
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

			{showWalletFlow ? (
				<BookingQuotePaymentPanel
					appointmentId={appointment.id}
					enabled={enabled && showWalletFlow}
					onPaid={handlePaid}
					hideFeeBreakdown={hideFeeBreakdown}
				/>
			) : (
				<div className="bg-muted/50 space-y-2 rounded-lg p-3 text-sm">
					<p className="text-muted-foreground text-xs">
						You will pay your notary in cash at the in-person session. No{" "}
						{einvoiceMode ? "online" : "wallet"} payment is required now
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
				) : showWalletFlow && quotePaid ? (
					<Button type="button" onClick={() => onConfirmed?.()}>
						Done
					</Button>
				) : showWalletFlow ? (
					<p className="text-muted-foreground self-center text-xs">
						{einvoiceMode
							? "Pay the e-invoice sent to your email to confirm"
							: "Pay from your wallet above to confirm"}
					</p>
				) : null}
			</div>
		</div>
	)
}
