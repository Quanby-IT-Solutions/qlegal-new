import { z } from "zod"

/** `YYYY-MM-DD` calendar date string pattern */
export const CALENDAR_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/

/** True when `value` is a real calendar date in `YYYY-MM-DD` form (UTC). */
export function isCalendarYmd(value: string): boolean {
	if (!CALENDAR_YMD_REGEX.test(value)) return false
	const [year, month, day] = value.split("-").map(part => Number(part))
	if (!year || !month || !day) return false
	const utc = new Date(Date.UTC(year, month - 1, day))
	return (
		utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
	)
}

/** Lexicographic compare for `YYYY-MM-DD` strings. */
export function compareCalendarYmd(left: string, right: string): number {
	return left.localeCompare(right)
}

export const CalendarYmdStringSchema = z
	.string()
	.regex(CALENDAR_YMD_REGEX, "Use YYYY-MM-DD format")
	.refine(isCalendarYmd, "Enter a valid calendar date")

/**
 * Philippine mobile digits after stripping spaces/dashes/parentheses.
 * Accepts `09XXXXXXXXX`, `9XXXXXXXXX`, `639XXXXXXXXX`, or `+639XXXXXXXXX`.
 */
export const PHILIPPINE_MOBILE_DIGITS_REGEX = /^(?:0|63)?9\d{9}$/

/**
 * Normalize a Philippine mobile input to E.164 (`+639XXXXXXXXX`), or `null` if invalid.
 */
export function normalizePhilippineMobile(value: string): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null
	if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return null
	const digits = trimmed.replace(/\D/g, "")
	if (!PHILIPPINE_MOBILE_DIGITS_REGEX.test(digits)) return null
	if (digits.startsWith("0")) return `+63${digits.slice(1)}`
	if (digits.startsWith("63")) return `+${digits}`
	return `+63${digits}`
}

/** Required Philippine mobile number for sign-up / contact fields. */
export const PhilippinePhoneSchema = z
	.string()
	.min(1, "Contact number is required")
	.max(32)
	.refine(value => normalizePhilippineMobile(value) !== null, {
		message: "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)",
	})

/**
 * Optional phone for profile updates. Empty is allowed; non-empty values must be
 * a Philippine mobile number (local or E.164), with optional formatting (` `, `-`, `()`,).
 */
export const OptionalPhoneSchema = z
	.string()
	.max(32)
	.refine(
		value => {
			const trimmed = value.trim()
			if (!trimmed) return true
			return normalizePhilippineMobile(trimmed) !== null
		},
		{
			message: "Enter a valid Philippine mobile number (e.g. 09XXXXXXXXX or +639XXXXXXXXX)",
		}
	)

export const IdParamSchema = z.object({
	id: z.coerce.string(),
})

export const NumericIdParamSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const TimestampFields = {
	createdAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
	updatedAt: z
		.union([z.date(), z.string()])
		.transform(val => (typeof val === "string" ? new Date(val) : val)),
}

export const PaginationInputSchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const PaginatedResponseMeta = z.object({
	page: z.number(),
	limit: z.number(),
	total: z.number(),
	totalPages: z.number(),
})
