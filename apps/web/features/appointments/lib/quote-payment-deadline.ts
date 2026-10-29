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

export function formatQuoteDeadlineRemaining(seconds: number): string {
	const safe = Math.max(0, Math.floor(seconds))
	const days = Math.floor(safe / 86_400)
	const hours = Math.floor((safe % 86_400) / 3_600)
	const minutes = Math.floor((safe % 3_600) / 60)
	const remainder = safe % 60
	if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`
	if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, "0")}m`
	return `${minutes}:${remainder.toString().padStart(2, "0")}`
}
