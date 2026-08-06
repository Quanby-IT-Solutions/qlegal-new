/** Digits and common phone formatting only (`+`, spaces, hyphens, parentheses). */
const PHONE_ALLOWED_CHARS = /[^\d+\s\-()]/g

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

/** Optional phone: empty is valid; otherwise 10–15 digits with allowed formatting. */
export function isValidPhoneInput(value: string): boolean {
	const trimmed = value.trim()
	if (!trimmed) return true
	if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return false
	const digits = trimmed.replace(/\D/g, "")
	return digits.length >= 10 && digits.length <= 15
}
