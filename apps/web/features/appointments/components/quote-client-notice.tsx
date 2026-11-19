"use client"

import { InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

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
			their Qredit wallet and is non-refundable. If they reschedule, 1 Qredit (PHP 50) is debited
			and the client pays nothing. After payment, a client reschedule costs 1 Qredit (PHP 50). The
			ENP or lawyer is not charged.
		</p>
	)
}

export const PLATFORM_FOUR_HOUR_POLICY_PLACEHOLDER =
	"After payment, the platform fee and Electronic Documentary Stamp Tax (EDST) are non-refundable. Any reschedule, refund, or no refund of the notarial act fee or consultation fee is between the client and the ENP or lawyer. The platform does not decide or issue that refund. If the ENP or lawyer cancels entirely, 1 Qredit (PHP 50) is deducted from their Qredit wallet and is non-refundable. Their reschedule also debits 1 Qredit (PHP 50), and the client pays nothing. After payment, a client reschedule costs 1 Qredit (PHP 50). The ENP or lawyer is not charged."

/** Fixed platform notice, then the ENP's policy or the four-hour default. */
export function EnpSessionPolicyNotice({
	enpName,
	enpPolicy,
	highlighted = false,
}: {
	enpName?: string | null
	enpPolicy?: string | null
	highlighted?: boolean
}) {
	const policy = enpPolicy?.trim() ?? ""
	const name = enpName?.trim() ?? ""
	const heading = name ? `${name}'s payment & cancellation policy` : "Payment & cancellation policy"

	return (
		<div
			role={highlighted ? "note" : undefined}
			aria-label={highlighted ? "Important payment information" : undefined}
			className={cn(
				"space-y-3",
				highlighted &&
					"rounded-xl border border-l-4 border-amber-200 border-l-amber-500 bg-amber-50/70 p-4 text-sm leading-relaxed text-slate-700 sm:p-5 dark:border-amber-900 dark:border-l-amber-500 dark:bg-amber-950/20 dark:text-slate-200"
			)}
		>
			{highlighted && (
				<div className="flex items-center gap-3">
					<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
						<HugeiconsIcon icon={InformationCircleIcon} className="size-5" aria-hidden />
					</span>
					<h3 className="font-semibold text-slate-950 dark:text-slate-50">
						Important payment information
					</h3>
				</div>
			)}
			<p>
				Once payment has been made, the platform fee and applicable eDST fees are non-refundable.
				Notarial service fees are also non-refundable; however, you may reschedule your appointment
				or choose another service offered by your ENP and apply your payment toward the new booking.
				Check the Payment Instructions &amp; Policy of the ENP when you Review Quote.
			</p>
			<div
				className={cn(
					"space-y-1",
					highlighted && "border-t border-amber-200/70 pt-3 dark:border-amber-900/70"
				)}
			>
				<p
					className={cn(
						"font-medium",
						highlighted && "font-semibold text-slate-950 dark:text-slate-50"
					)}
				>
					{heading}
				</p>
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
