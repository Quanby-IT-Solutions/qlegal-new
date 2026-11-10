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
			The first cancellation during a notarization session is free. Each later in-session
			cancellation costs <strong>1 Qredit (PHP 50)</strong>.
		</p>
	)
}

export const PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER =
	"The first cancellation during a notarization session is free. Each later in-session cancellation costs 1 Qredit (PHP 50)."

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
				Please note that eDST fees are non-refundable. Only Qredits already consumed in a
				transaction are non-refundable, except where required by applicable law. The applicable
				cancellation and no-show fees will also apply.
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
