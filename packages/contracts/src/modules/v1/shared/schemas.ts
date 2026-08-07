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
 * Optional phone for profile updates. Empty is allowed; non-empty values must be
 * digits with optional leading `+` and common formatting (` `, `-`, `()`,).
 * Digit count follows E.164 (10–15).
 */
export const OptionalPhoneSchema = z
	.string()
	.max(32)
	.refine(
		value => {
			const trimmed = value.trim()
			if (!trimmed) return true
			if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return false
			const digits = trimmed.replace(/\D/g, "")
			return digits.length >= 10 && digits.length <= 15
		},
		{
			message:
				"Phone must use numbers only (optional + and spaces/dashes), with 10–15 digits",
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
