"use client"

import type { Appointment, BookingQuotePaymentStatus } from "@repo/contracts"

import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { BookingQuotePaymentContent } from "@/features/appointments/components/booking-quote-payment-content"

/** RON-141: anchor the NEXT STEP banner scrolls to. */
export const CTC_PAYMENT_SECTION_ID = "ctc-payment"

export const CTC_NO_PAYMENT_METHOD_TEXT =
	"Your notary hasn't set up a payment method yet. Message them in QChat to add GCash, Maya, bank transfer or online payment details."

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function scrollToCtcPaymentSection() {
	if (typeof document === "undefined") return
	document
		.getElementById(CTC_PAYMENT_SECTION_ID)
		?.scrollIntoView({ behavior: "smooth", block: "start" })
}

/**
 * RON-141: the principal pays an approved Certified True Copy fee quote from the request page.
 * Reuses the booking quote payment flow (channel choice → direct-payment proof or AltPayNet)
 * without the booking Review quote dialog. Cash is never offered for a CTC.
 */
export function CtcPaymentSection({
	quoteAppointmentId,
	feePhp,
	edstAmountPhp = 0,
	paymentStatus,
}: {
	quoteAppointmentId: string
	/** Total quoted (notarial fee + eDST). */
	feePhp: number | null
	/** RON-223: the eDST part of `feePhp`. 0 for CTCs quoted before eDST was required. */
	edstAmountPhp?: number
	paymentStatus: BookingQuotePaymentStatus | undefined
}) {
	const aptQ = useAppointmentQuery(quoteAppointmentId)
	const appointment = aptQ.data as Appointment | undefined
	const noChannels =
		Boolean(paymentStatus) &&
		!paymentStatus?.externalPayment &&
		!appointment?.quotePaymentChannel &&
		(paymentStatus?.availablePaymentChannels ?? []).filter(c => c !== "cash").length === 0

	return (
		<section
			id={CTC_PAYMENT_SECTION_ID}
			aria-label="Pay the Certified True Copy fee"
			className="max-w-2xl scroll-mt-24 space-y-3 rounded-lg border p-4"
		>
			<div className="space-y-1">
				<p className="text-sm font-semibold">Pay the Certified True Copy fee</p>
				{typeof feePhp === "number" && feePhp > 0 && edstAmountPhp > 0 ? (
					<dl aria-label="Quote breakdown" className="max-w-sm space-y-1 text-sm">
						<div className="flex justify-between gap-3">
							<dt className="text-muted-foreground">Notarial fee</dt>
							<dd className="tabular-nums">{formatPhp(Math.max(0, feePhp - edstAmountPhp))}</dd>
						</div>
						<div className="flex justify-between gap-3">
							<dt className="text-muted-foreground">eDST (documentary stamp tax)</dt>
							<dd className="tabular-nums">{formatPhp(edstAmountPhp)}</dd>
						</div>
						<div className="flex justify-between gap-3 border-t pt-1 font-semibold">
							<dt>Total to pay</dt>
							<dd className="tabular-nums">{formatPhp(feePhp)}</dd>
						</div>
					</dl>
				) : typeof feePhp === "number" && feePhp > 0 ? (
					<p className="text-sm">
						Fee quoted by your notary: <span className="font-semibold">{formatPhp(feePhp)}</span>
					</p>
				) : null}
				<p className="text-muted-foreground text-xs">
					Your notary certifies the copy after the payment is confirmed.
				</p>
			</div>
			{noChannels ? (
				<p className="text-sm text-amber-700 dark:text-amber-400" role="status">
					{CTC_NO_PAYMENT_METHOD_TEXT}
				</p>
			) : appointment ? (
				<BookingQuotePaymentContent
					appointment={appointment}
					allowCash={false}
					paidMessage="Payment received — your notary can now certify the copy"
					idPrefix="ctc-pay"
				/>
			) : (
				<p className="text-muted-foreground text-sm">Loading payment options…</p>
			)}
		</section>
	)
}
