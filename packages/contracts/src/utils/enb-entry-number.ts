/** SC entry number: Document No.-Page No.-Month No.-Year (e.g. `1-001-04-2026`). */

const SC_ENTRY_NO_PATTERN = /^\d+-\d{3}-\d{2}-\d{4}$/

export function parseDocumentNoFromActNumber(actNumber: string): string {
	const parts = actNumber.trim().split("-")
	const last = parts[parts.length - 1]
	const n = Number.parseInt(last ?? "", 10)
	if (Number.isFinite(n)) return String(n)
	return actNumber.trim() || "1"
}

export function formatEnbEntryNumber(input: {
	actNumber: string
	pageNo: string | null
	executedAt: Date | string
}): string {
	const trimmed = input.actNumber.trim()
	if (SC_ENTRY_NO_PATTERN.test(trimmed)) return trimmed

	const d = input.executedAt instanceof Date ? input.executedAt : new Date(input.executedAt)
	if (Number.isNaN(d.getTime())) return trimmed || "—"

	const month = String(d.getMonth() + 1).padStart(2, "0")
	const year = d.getFullYear()
	const docNo = parseDocumentNoFromActNumber(trimmed)
	const page =
		(input.pageNo?.trim() || "001").replace(/\D/g, "").padStart(3, "0").slice(-3) || "001"
	return `${docNo}-${page}-${month}-${year}`
}
