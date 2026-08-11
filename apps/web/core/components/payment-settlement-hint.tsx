"use client"

function formatSettlementDate(iso: string): string {
	try {
		return new Date(iso).toLocaleDateString("en-PH", {
			year: "numeric",
			month: "short",
			day: "numeric",
		})
	} catch {
		return iso
	}
}

export function PaymentSettlementHint({
	settlementStatus,
	settlementDueAt,
	settledAt,
	className,
	variant = "default",
}: {
	settlementStatus?: "pending" | "settled" | "cancelled" | "not_applicable" | null
	settlementDueAt?: string | null
	settledAt?: string | null
	className?: string
	/** Client-facing copy for booking quote / session fee payments. */
	variant?: "default" | "quote" | "reusable"
}) {
	if (settlementStatus === "pending") {
		const releaseBy = settlementDueAt ? formatSettlementDate(settlementDueAt) : null
		const reusableCopy = releaseBy
			? `Your saved payment stays on hold during the T+3 settlement period (until about ${releaseBy}). It is not refunded and can be applied to your next quote before it settles to a notary.`
			: "Your saved payment stays on hold during the T+3 settlement period (about 3 business days). It is not refunded and can be applied to your next quote before it settles to a notary."
		const quoteCopy = releaseBy
			? `Your payment is confirmed. No action is needed. It will be released to your notary after standard processing, by ${releaseBy}.`
			: "Your payment is confirmed. No action is needed. It will be released to your notary after standard processing, usually within 3 business days."
		const defaultCopy = releaseBy
			? `Payment received. Settlement to platform account expected by ${releaseBy}.`
			: "Payment received. Settlement is pending (T+3)."

		return (
			<p className={className ?? "text-muted-foreground text-center text-xs leading-relaxed"}>
				{variant === "reusable" ? reusableCopy : variant === "quote" ? quoteCopy : defaultCopy}
			</p>
		)
	}

	if (settlementStatus === "settled" && settledAt) {
		return (
			<p className={className ?? "text-muted-foreground text-center text-xs leading-relaxed"}>
				{variant === "reusable"
					? `This saved payment settled on ${formatSettlementDate(settledAt)}. If you have not applied it to a new quote yet, contact support.`
					: variant === "quote"
						? `Payment settled to your notary on ${formatSettlementDate(settledAt)}.`
						: `Settled on ${formatSettlementDate(settledAt)}.`}
			</p>
		)
	}

	return null
}
