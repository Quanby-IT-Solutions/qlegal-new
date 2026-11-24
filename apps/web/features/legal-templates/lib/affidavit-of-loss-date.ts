const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
]

function dateParts(value: string) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
	if (!match) return null

	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null

	const parsed = new Date(0)
	parsed.setUTCHours(0, 0, 0, 0)
	parsed.setUTCFullYear(year, month - 1, day)
	if (
		parsed.getUTCFullYear() !== year ||
		parsed.getUTCMonth() !== month - 1 ||
		parsed.getUTCDate() !== day
	) {
		return null
	}

	return { year, month, day }
}

export function isValidAffidavitLossDate(value: string) {
	return dateParts(value) !== null
}

function ordinalSuffix(day: number) {
	if (day % 100 >= 11 && day % 100 <= 13) return "th"

	switch (day % 10) {
		case 1:
			return "st"
		case 2:
			return "nd"
		case 3:
			return "rd"
		default:
			return "th"
	}
}

export function formatAffidavitLossDate(value: string) {
	const parts = dateParts(value)
	if (!parts) return ""

	return `${parts.day}${ordinalSuffix(parts.day)} of ${MONTHS[parts.month - 1]}, ${parts.year}`
}

export function migrateLegacyAffidavitLossDate(
	dayValue?: string,
	monthValue?: string,
	yearValue?: string
) {
	const day = Number(dayValue)
	const monthName = monthValue?.trim().toLowerCase() ?? ""
	const month = MONTHS.findIndex(
		candidate =>
			candidate.toLowerCase() === monthName ||
			(monthName.length === 3 && candidate.slice(0, 3).toLowerCase() === monthName)
	)
	const rawYear = yearValue?.trim() ?? ""
	const year = /^\d{2}$/.test(rawYear) ? `20${rawYear}` : rawYear
	if (month < 0 || !/^\d{4}$/.test(year) || !Number.isInteger(day)) return ""

	const value = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
	return isValidAffidavitLossDate(value) ? value : ""
}
