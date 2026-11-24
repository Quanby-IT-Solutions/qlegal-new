import {
	QUOTE_PAYMENT_DEADLINE_MAX_MINUTES,
	QUOTE_PAYMENT_DEADLINE_MIN_MINUTES,
} from "@repo/contracts"

export type QuoteDeadlineUnit = "minutes" | "hours" | "days"

export function quoteDeadlineMinutes(amount: number, unit: QuoteDeadlineUnit): number | null {
	if (!Number.isInteger(amount) || amount <= 0) return null
	const minutes = unit === "days" ? amount * 24 * 60 : unit === "hours" ? amount * 60 : amount
	if (
		minutes < QUOTE_PAYMENT_DEADLINE_MIN_MINUTES ||
		minutes > QUOTE_PAYMENT_DEADLINE_MAX_MINUTES
	) {
		return null
	}
	return minutes
}

export function formatQuoteDeadline(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return new Intl.DateTimeFormat("en-PH", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}
