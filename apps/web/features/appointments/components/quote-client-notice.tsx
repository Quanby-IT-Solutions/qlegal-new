"use client"

import { brand } from "@/core/brand/brand"

/** Client-facing replacement for billing-arrangement peso figures. */
export const BILLING_ARRANGEMENT_CLIENT_NOTICE =
	"Your ENP will send you a billing arrangement internally. Nothing is due on the platform."

export function BillingArrangementClientNotice() {
	return (
		<p className="text-muted-foreground text-left text-sm">{BILLING_ARRANGEMENT_CLIENT_NOTICE}</p>
	)
}

interface QuoteClientNoticeProps {
	secretaryName?: string | null
	secretaryPhone?: string | null
	/** When false, the payment-and-proof paragraph is omitted. */
	feeRequired: boolean
}

/** Payment, secretary, and cancellation terms the client sees when reviewing a quote. */
export function QuoteClientNotice({
	secretaryName,
	secretaryPhone,
	feeRequired,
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
							contact my secretary at <strong>{contactDetail}</strong> or send me a message
							through <strong>QChat</strong>
						</>
					) : (
						<>
							send me a message through <strong>QChat</strong>
						</>
					)}{" "}
					for confirmation.
				</p>
			) : null}
			<p>
				Please note that the{" "}
				<strong>{brand.notarialFacility} platform fee is strictly non-refundable</strong>, except
				where required by applicable law. The applicable cancellation and no-show fees will also
				apply.
			</p>
			<p>
				If you need to cancel or reschedule your appointment, please notify us{" "}
				<strong>at least four (4) hours before your scheduled appointment</strong> to allow us to
				accommodate other clients. Thank you for your understanding and cooperation.
			</p>
		</div>
	)
}
