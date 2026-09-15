/** Digits and common phone formatting only (`+`, spaces, hyphens, parentheses). */
const PHONE_ALLOWED_CHARS = /[^\d+\s\-()]/g

/**
 * Philippine mobile digits after stripping spaces/dashes/parentheses.
 * Accepts `09XXXXXXXXX`, `9XXXXXXXXX`, `639XXXXXXXXX`, or `+639XXXXXXXXX`.
 */
export const PHILIPPINE_MOBILE_DIGITS_REGEX = /^(?:0|63)?9\d{9}$/

/**
 * Strip letters and other non-phone characters while typing.
 * Keeps a single leading `+` when present.
 */
export function sanitizePhoneInput(value: string): string {
	const cleaned = value.replace(PHONE_ALLOWED_CHARS, "")
	const hasPlus = cleaned.startsWith("+")
	const withoutExtraPlus = cleaned.replace(/\+/g, "")
	return hasPlus ? `+${withoutExtraPlus}` : withoutExtraPlus
}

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

/** Optional phone: empty is valid; otherwise must be a Philippine mobile number. */
export function isValidPhoneInput(value: string): boolean {
	const trimmed = value.trim()
	if (!trimmed) return true
	return normalizePhilippineMobile(trimmed) !== null
}

/** Required Philippine mobile for sign-up. */
export function isValidPhilippinePhoneInput(value: string): boolean {
	return normalizePhilippineMobile(value.trim()) !== null
}
