/** SC entry number: Document No.-Page No.-Month No.-Year (e.g. `1-001-04-2026`). */

export function parseDocumentNo(registryNo: string): string {
	const parts = registryNo.trim().split("-")
	const last = parts[parts.length - 1]
	const n = Number.parseInt(last ?? "", 10)
	if (Number.isFinite(n)) return String(n)
	return registryNo.trim() || "—"
}

export function formatScEntryNo(input: {
	registryNo: string
	pageNo: string | null
	executedAt: string
	date: string
}): string {
	const d = new Date(input.executedAt || input.date)
	if (Number.isNaN(d.getTime())) return input.registryNo

	const month = String(d.getMonth() + 1).padStart(2, "0")
	const year = d.getFullYear()
	const docNo = parseDocumentNo(input.registryNo)
	const page =
		(input.pageNo?.trim() || "001").replace(/\D/g, "").padStart(3, "0").slice(-3) || "001"
	return `${docNo}-${page}-${month}-${year}`
}
