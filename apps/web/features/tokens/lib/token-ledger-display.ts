import type { TokenLedgerEntry } from "@repo/contracts"

export type TokenLedgerEntryLike = Pick<
	TokenLedgerEntry,
	"id" | "entryType" | "amountTokens" | "appointmentId" | "createdAt" | "metadata"
> & {
	appointmentTitle?: string | null
}

export function tokenLedgerEntryLabel(entry: TokenLedgerEntryLike): string {
	switch (entry.entryType) {
		case "cancel_credit":
			return entry.appointmentTitle
				? `Credited from cancelled booking · ${entry.appointmentTitle}`
				: "Credited from cancelled booking"
		case "wallet_migration":
			return "Migrated from previous wallet balance"
		case "quote_apply":
			return entry.appointmentTitle
				? `Applied to quote · ${entry.appointmentTitle}`
				: "Applied to a quote"
		case "quote_apply_reversal":
			return entry.appointmentTitle
				? `Restored from quote · ${entry.appointmentTitle}`
				: "Restored from a quote"
		case "purchase":
			return "Token purchase"
		case "signup_bonus":
			return "Signup bonus"
		default:
			return "Token activity"
	}
}

/** Cancel / migration credits (positive amounts). */
export function activeTokenCreditSources(entries: TokenLedgerEntryLike[]): TokenLedgerEntryLike[] {
	return entries.filter(
		e =>
			(e.entryType === "cancel_credit" || e.entryType === "wallet_migration") &&
			e.amountTokens > 0
	)
}

export function formatTokenLedgerDate(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
	})
}
