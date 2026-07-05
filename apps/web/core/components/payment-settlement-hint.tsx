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
}: {
	settlementStatus?: "pending" | "settled" | "cancelled" | "not_applicable" | null
	settlementDueAt?: string | null
	settledAt?: string | null
	className?: string
}) {
	if (settlementStatus === "pending" && settlementDueAt) {
		return (
			<p className={className ?? "text-muted-foreground text-center text-xs leading-relaxed"}>
				Payment received. Settlement to platform account expected by{" "}
				{formatSettlementDate(settlementDueAt)}.
			</p>
		)
	}

	if (settlementStatus === "settled" && settledAt) {
		return (
			<p className={className ?? "text-muted-foreground text-center text-xs leading-relaxed"}>
				Settled on {formatSettlementDate(settledAt)}.
			</p>
		)
	}

	return null
}
