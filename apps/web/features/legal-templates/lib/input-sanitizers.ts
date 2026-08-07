const DIGITS_ONLY_KEY_PATTERN = /(age|day|days|year|count|copies)$/i

export function sanitizeNumericLikeFieldValue(key: string, value: string) {
	if (!DIGITS_ONLY_KEY_PATTERN.test(key)) {
		return value
	}

	return value.replace(/\D+/g, "")
}
