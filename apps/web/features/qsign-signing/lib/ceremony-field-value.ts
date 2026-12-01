/** Local calendar day as `YYYY-MM-DD` for `<input type="date">`. */
export function todayDateInputValue(now = new Date()): string {
	const year = now.getFullYear()
	const month = String(now.getMonth() + 1).padStart(2, "0")
	const day = String(now.getDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

/** Document-friendly date from an `<input type="date">` value. */
export function formatCeremonyDateValue(yyyyMmDd: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim())
	if (!match) return yyyyMmDd.trim()
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	if (!year || !month || !day) return yyyyMmDd.trim()
	return new Date(year, month - 1, day).toLocaleDateString("en-PH", {
		year: "numeric",
		month: "long",
		day: "numeric",
	})
}

/** Initials are always uppercase letters/spaces only. */
export function normalizeCeremonyInitials(value: string): string {
	return value.toUpperCase().replace(/[^A-Z.\s-]/g, "").slice(0, 12)
}

/**
 * Default typed value for a ceremony TEXT field.
 * Placement has no separate Name type — Text slots are usually the printed name.
 */
export function defaultCeremonyTextValue(signerName?: string | null): string {
	return signerName?.trim() ?? ""
}
