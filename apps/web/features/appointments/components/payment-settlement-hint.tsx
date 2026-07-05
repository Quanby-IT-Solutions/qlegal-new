"use client"

import { format, parseISO } from "date-fns"

import type { MeetingPaymentStatus } from "@repo/contracts"

function formatReleaseDate(iso: string): string {
	try {
		return format(parseISO(iso), "MMM d, yyyy")
	} catch {
		return iso
	}
}

export function PaymentSettlementHint({
	paymentStatus,
	className,
}: {
	paymentStatus?: Pick<
		MeetingPaymentStatus,
		"settlementStatus" | "settlementDueAt" | "settledAt" | "paid"
	> | null
	className?: string
}) {
	if (!paymentStatus?.paid) return null

	if (paymentStatus.settlementStatus === "pending" && paymentStatus.settlementDueAt) {
		return (
			<p className={className ?? "text-muted-foreground text-xs"}>
				Payment received · funds release on {formatReleaseDate(paymentStatus.settlementDueAt)} (T+3
				business days)
			</p>
		)
	}

	if (paymentStatus.settlementStatus === "settled" && paymentStatus.settledAt) {
		return (
			<p className={className ?? "text-muted-foreground text-xs"}>
				Funds released on {formatReleaseDate(paymentStatus.settledAt)}
			</p>
		)
	}

	return null
}
