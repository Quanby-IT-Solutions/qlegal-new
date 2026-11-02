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

export type PostpaidInvoiceCsvPreview = {
	format: "csv"
	filename: string
	csv: string
}

export type PostpaidInvoicePdfPreview = {
	format: "pdf"
	filename: string
	blobUrl: string
	pdfBase64: string
}

export type PostpaidInvoicePreview = PostpaidInvoiceCsvPreview | PostpaidInvoicePdfPreview

export function buildPostpaidInvoiceCsvPreview(
	filename: string,
	csv: string
): PostpaidInvoiceCsvPreview {
	return { format: "csv", filename, csv }
}

export function buildPostpaidInvoicePdfPreview(
	filename: string,
	pdfBase64: string
): PostpaidInvoicePdfPreview {
	const bytes = Uint8Array.from(atob(pdfBase64), char => char.charCodeAt(0))
	const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }))
	return { format: "pdf", filename, blobUrl, pdfBase64 }
}

export function revokePostpaidInvoicePreview(preview: PostpaidInvoicePreview | null): void {
	if (preview?.format === "pdf") URL.revokeObjectURL(preview.blobUrl)
}

export function downloadPostpaidInvoicePreview(preview: PostpaidInvoicePreview): void {
	if (preview.format === "csv") {
		downloadPostpaidInvoiceCsvFile(preview.filename, preview.csv)
		return
	}
	downloadPostpaidInvoicePdfFile(preview.filename, preview.pdfBase64)
}
