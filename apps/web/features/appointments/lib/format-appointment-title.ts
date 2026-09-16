/**
 * Turn upload-style filenames into readable page titles.
 * Keeps normal titles unchanged; softens SCREAMING_SNAKE / dashed names.
 */
export function formatAppointmentTitleDisplay(raw: string): string {
	const trimmed = raw.trim()
	if (!trimmed) return raw

	const withoutExt = trimmed.replace(/\.(pdf|docx?|png|jpe?g|webp)$/i, "")
	const spaced = withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim()
	if (!spaced) return trimmed

	const looksEncoded =
		/[_-]/.test(withoutExt) ||
		(withoutExt === withoutExt.toUpperCase() && /[A-Z]/.test(withoutExt) && withoutExt.length > 24)

	if (!looksEncoded) return spaced === withoutExt ? trimmed : spaced

	return spaced
		.toLowerCase()
		.replace(/\b([a-z])/g, char => char.toUpperCase())
}
