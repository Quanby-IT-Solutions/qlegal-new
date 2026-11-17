"use client"

/** Client-facing replacement for billing-arrangement peso figures. */
export const BILLING_ARRANGEMENT_CLIENT_NOTICE =
	"Your ENP will send you a billing arrangement internally. Nothing is due on the platform."

export function BillingArrangementClientNotice() {
	return (
		<p className="text-muted-foreground text-left text-sm">{BILLING_ARRANGEMENT_CLIENT_NOTICE}</p>
	)
}

/** Shown when the ENP has not written their own payment and cancellation policy. */
export function FourHourCancellationPolicy() {
	return (
		<p>
			If the ENP or lawyer cancels the transaction entirely, 1 Qredit (PHP 50) is deducted from
			their Qredit wallet and is non-refundable. If they reschedule, 1 Qredit (PHP 50) is
			debited and the client pays nothing. After payment, a client reschedule costs 1 Qredit
			(PHP 50). The ENP or lawyer is not charged.
		</p>
	)
}

export const PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER =
	"After payment, the platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between the client and the ENP or lawyer. The platform does not decide or issue that refund. If the ENP or lawyer cancels entirely, 1 Qredit (PHP 50) is deducted from their Qredit wallet and is non-refundable. Their reschedule also debits 1 Qredit (PHP 50), and the client pays nothing. After payment, a client reschedule costs 1 Qredit (PHP 50). The ENP or lawyer is not charged."

/** Fixed platform notice, then the ENP's policy or the four-hour default. */
export function EnpSessionPolicyNotice({
	enpName,
	enpPolicy,
}: {
	enpName?: string | null
	enpPolicy?: string | null
}) {
	const policy = enpPolicy?.trim() ?? ""
	const name = enpName?.trim() ?? ""
	const heading = name ? `${name}'s payment & cancellation policy` : "Payment & cancellation policy"

	return (
		<div className="space-y-3">
			<p>
				Once payment has been made, the platform fee and applicable eDST fees are
				non-refundable. Notarial service fees are also non-refundable; however, you may
				reschedule your appointment or choose another service offered by your ENP and apply
				your payment toward the new booking. Check the Payment Instructions &amp; Policy of
				the ENP when you Review Quote.
			</p>
			<div className="space-y-1">
				<p className="font-medium">{heading}</p>
				{policy ? <p className="whitespace-pre-wrap">{policy}</p> : <FourHourCancellationPolicy />}
			</div>
		</div>
	)
}

interface QuoteClientNoticeProps {
	secretaryName?: string | null
	secretaryPhone?: string | null
	/** When false, the payment-and-proof paragraph is omitted. */
	feeRequired: boolean
	enpName?: string | null
	enpPolicy?: string | null
}

/** Payment, secretary, and cancellation terms the client sees when reviewing a quote. */
export function QuoteClientNotice({
	secretaryName,
	secretaryPhone,
	feeRequired,
	enpName,
	enpPolicy,
}: QuoteClientNoticeProps) {
	const name = secretaryName?.trim() ?? ""
	const phone = secretaryPhone?.trim() ?? ""
	const contactDetail = name && phone ? `${name} / ${phone}` : phone || name

	return (
		<div className="bg-muted/40 space-y-3 rounded-lg border p-3 text-left text-sm leading-relaxed">
			{feeRequired ? (
				<p>
					Please ensure that payment is completed and proof of payment is uploaded{" "}
					<strong>before your scheduled consultation or notarization</strong>. Once payment has been
					uploaded, kindly{" "}
					{contactDetail ? (
						<>
							contact my secretary at <strong>{contactDetail}</strong> or send me a message through{" "}
							<strong>QChat</strong>
						</>
					) : (
						<>
							send me a message through <strong>QChat</strong>
						</>
					)}{" "}
					for confirmation.
				</p>
			) : null}
			<EnpSessionPolicyNotice enpName={enpName} enpPolicy={enpPolicy} />
		</div>
	)
}
