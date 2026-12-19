export interface BatchManifestRow {
	index: number
	filename: string
	category: string
	documentNo: string
	pageNo: string
	bookNo: string
	series: string
	notarizedAtIso: string | null
	verificationCode: string | null
	verificationUrl: string | null
	status: string
}

function escapeCsvCell(value: string): string {
	if (/[",\r\n]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

export function formatManilaTimestamp(iso: string | null): string {
	if (!iso) return ""
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return ""
	try {
		return (
			new Intl.DateTimeFormat("en-PH", {
				timeZone: "Asia/Manila",
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				second: "2-digit",
				hour12: false,
			}).format(date) + " PHT"
		)
	} catch {
		return iso
	}
}

export function buildBatchManifestCsv(rows: BatchManifestRow[]): string {
	const headers = [
		"#",
		"Filename",
		"Category",
		"Document No.",
		"Page No.",
		"Book No.",
		"Series",
		"Notarized At (PHT)",
		"Status",
		"Verification Code",
		"Verification URL",
	]
	const lines = [headers.map(escapeCsvCell).join(",")]
	for (const r of rows) {
		lines.push(
			[
				String(r.index),
				r.filename,
				r.category,
				r.documentNo,
				r.pageNo,
				r.bookNo,
				r.series,
				formatManilaTimestamp(r.notarizedAtIso),
				r.status,
				r.verificationCode ?? "",
				r.verificationUrl ?? "",
			]
				.map(escapeCsvCell)
				.join(",")
		)
	}
	return lines.join("\r\n") + "\r\n"
}
