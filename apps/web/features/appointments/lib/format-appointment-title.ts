/**
 * Turn upload-style filenames into readable page titles.
 * Keeps normal titles unchanged; softens SCREAMING_SNAKE / dashed names.
 */
/** Short connector words that stay lowercase mid-title ("Affidavit of Loss"). */
const MINOR_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"])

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
		.split(" ")
		.map((word, index) =>
			index > 0 && MINOR_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)
		)
		.join(" ")
}
