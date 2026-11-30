import type { AdminQreditUsageSummaryResult } from "@repo/contracts"

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}

function csvEscape(value: string | number | null | undefined): string {
	const text = value === null || value === undefined ? "" : String(value)
	if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`
	return text
}

export function downloadAdminQreditUsageSummaryCsv(result: AdminQreditUsageSummaryResult): void {
	const header = [
		"ENP",
		"Email",
		"Roll No",
		"Qredits",
		"Amount PHP",
		"Prepaid Qredits",
		"Postpaid Qredits",
		"Services",
	]
	const rows = result.items.map(item => [
		item.enp.name,
		item.enp.email,
		item.enp.rollNo ?? "",
		item.totals.qredits,
		item.totals.amountPhp,
		item.totals.prepaidQredits,
		item.totals.postpaidQredits,
		item.byService.map(s => `${s.service}:${s.qredits}`).join("; "),
	])
	const csv = [header, ...rows].map(row => row.map(csvEscape).join(",")).join("\n")
	downloadBlob(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
		`qredit-usage-by-enp-${result.period.preset}.csv`
	)
}
