import type { WalletLedgerEntry } from "@repo/contracts"

export type WalletLedgerEntryLike = Pick<
	WalletLedgerEntry,
	| "id"
	| "entryType"
	| "amountPhp"
	| "remainingPhp"
	| "appointmentTitle"
	| "appointmentId"
	| "createdAt"
>

export function walletLedgerEntryLabel(entry: WalletLedgerEntryLike): string {
	switch (entry.entryType) {
		case "cancel_credit":
			return entry.appointmentTitle
				? `Cancelled booking · ${entry.appointmentTitle}`
				: "Cancelled booking"
		case "migration":
			return "Wallet balance (migrated)"
		case "top_up":
			return "Top-up"
		case "quote_apply":
			return entry.appointmentTitle
				? `Credit applied to quote · ${entry.appointmentTitle}`
				: "Credit applied to a quote"
		case "quote_apply_reversal":
			return entry.appointmentTitle
				? `Restored from quote · ${entry.appointmentTitle}`
				: "Restored from a quote"
		case "upload_limit_purchase":
			return "Upload limit upgrade"
		case "ctc_fee":
			return "Certified true copy fee"
		case "refund_pending":
			return "Refund requested (pending approval)"
		case "refund_completed":
			return "Refund completed"
		case "refund_rejected":
			return "Refund request declined — balance restored"
		case "cancellation_fee":
			return "Cancellation fee"
		default:
			return "Wallet activity"
	}
}

/** Ledger rows that still contribute to available balance. */
export function activeWalletBalanceSources(
	entries: WalletLedgerEntryLike[]
): WalletLedgerEntryLike[] {
	return entries.filter(
		e =>
			(e.entryType === "cancel_credit" ||
				e.entryType === "migration" ||
				e.entryType === "top_up") &&
			(e.remainingPhp ?? 0) > 0
	)
}

/**
 * Human-readable summary of where available balance still comes from.
 * Collapses duplicates (e.g. six top-ups → "Top-ups (6)").
 */
export function formatActiveWalletBalanceSources(entries: WalletLedgerEntryLike[]): string | null {
	const sources = activeWalletBalanceSources(entries)
	if (sources.length === 0) return null

	const counts = new Map<string, number>()
	for (const entry of sources) {
		const base =
			entry.entryType === "top_up"
				? "Top-up"
				: entry.entryType === "migration"
					? "Wallet balance (migrated)"
					: walletLedgerEntryLabel(entry)
		counts.set(base, (counts.get(base) ?? 0) + 1)
	}

	return [...counts.entries()]
		.map(([label, count]) => {
			if (count <= 1) return label
			if (label === "Top-up") return `Top-ups (${count})`
			return `${label} (${count})`
		})
		.join(" · ")
}

/** @deprecated Use activeWalletBalanceSources */
export const activeWalletCreditSources = activeWalletBalanceSources

export function formatWalletLedgerDate(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
	})
}
