import { z } from "zod"

/** Client-declared session signers (includes ENP + principal + co-signers). */
export const EXPECTED_SESSION_SIGNER_COUNT_MIN = 2 as const
export const EXPECTED_SESSION_SIGNER_COUNT_MAX = 10 as const
export const EXPECTED_SESSION_SIGNER_COUNT_DEFAULT = 2 as const

export const ExpectedSessionSignerCountSchema = z
	.number()
	.int()
	.min(EXPECTED_SESSION_SIGNER_COUNT_MIN)
	.max(EXPECTED_SESSION_SIGNER_COUNT_MAX)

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

export const BOUNDED_JSON_RECORD_MAX_KEYS = 200
export const BOUNDED_JSON_RECORD_KEY_MAX_LENGTH = 120
export const BOUNDED_JSON_STRING_MAX_LENGTH = 5000
export const BOUNDED_JSON_ARRAY_MAX_ITEMS = 100
export const BOUNDED_JSON_MAX_DEPTH = 5

export type BoundedJsonValue =
	| string
	| number
	| boolean
	| null
	| BoundedJsonValue[]
	| { [key: string]: BoundedJsonValue }

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false
	const prototype = Object.getPrototypeOf(value)
	return prototype === Object.prototype || prototype === null
}

function isBoundedJsonRecord(value: unknown, depth = 0): value is Record<string, unknown> {
	if (!isPlainRecord(value)) return false
	if (depth > BOUNDED_JSON_MAX_DEPTH) return false

	const entries = Object.entries(value)
	if (entries.length > BOUNDED_JSON_RECORD_MAX_KEYS) return false

	return entries.every(
		([key, entryValue]) =>
			key.length > 0 &&
			key.length <= BOUNDED_JSON_RECORD_KEY_MAX_LENGTH &&
			isBoundedJsonValue(entryValue, depth + 1)
	)
}

function isBoundedJsonValue(value: unknown, depth: number): value is BoundedJsonValue {
	if (value === null) return true
	if (typeof value === "string") return value.length <= BOUNDED_JSON_STRING_MAX_LENGTH
	if (typeof value === "number") return Number.isFinite(value)
	if (typeof value === "boolean") return true

	if (Array.isArray(value)) {
		return (
			value.length <= BOUNDED_JSON_ARRAY_MAX_ITEMS &&
			value.every(entry => isBoundedJsonValue(entry, depth + 1))
		)
	}

	return isBoundedJsonRecord(value, depth)
}

export const BoundedJsonRecordSchema = z.custom<Record<string, unknown>>(isBoundedJsonRecord, {
	message: `Expected a JSON object with at most ${BOUNDED_JSON_RECORD_MAX_KEYS} keys and bounded JSON values`,
})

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

/** Firm branding color (`#RRGGBB`). */
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/

export const HexColorSchema = z.string().regex(HEX_COLOR_REGEX, "Color must be #RRGGBB")
