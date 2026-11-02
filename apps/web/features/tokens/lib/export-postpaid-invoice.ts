function triggerBrowserDownload(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = filename
	link.click()
	URL.revokeObjectURL(url)
}

export function downloadPostpaidInvoiceCsvFile(filename: string, csv: string): void {
	triggerBrowserDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename)
}

export function downloadPostpaidInvoicePdfFile(filename: string, pdfBase64: string): void {
	const bytes = Uint8Array.from(atob(pdfBase64), char => char.charCodeAt(0))
	triggerBrowserDownload(new Blob([bytes], { type: "application/pdf" }), filename)
}
