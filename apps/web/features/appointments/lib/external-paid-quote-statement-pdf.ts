import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

import { brand } from "@/core/brand/brand"

export type ExternalPaidQuoteStatementLine = { label: string }

export type ExternalPaidQuoteStatementInput = {
	lines: ExternalPaidQuoteStatementLine[]
	externalPaidFeePhp: number
	reference: string
	clientName?: string | null
	enpName?: string | null
	issuedAt?: string | null
}

function php(amount: number): string {
	return `PHP ${amount.toLocaleString("en-PH")}`
}

function escapeCsvField(value: string): string {
	if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
	return value
}

function statementFilenameStem(reference: string): string {
	const safe = reference.trim().replace(/[^\w.-]+/g, "-")
	return `billing-arrangement-${safe || "quote"}`
}

export async function buildExternalPaidQuoteStatementPdf(
	input: ExternalPaidQuoteStatementInput
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage([595.28, 841.89])
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const ink = rgb(0.12, 0.12, 0.12)
	const muted = rgb(0.35, 0.35, 0.35)
	let y = 780

	const draw = (text: string, options?: { size?: number; bold?: boolean; muted?: boolean }) => {
		const clipped = text.length > 90 ? `${text.slice(0, 87)}...` : text
		page.drawText(clipped, {
			x: 48,
			y,
			size: options?.size ?? 11,
			font: options?.bold ? bold : font,
			color: options?.muted ? muted : ink,
		})
		y -= (options?.size ?? 11) + 8
	}

	draw("Billing arrangement", { size: 18, bold: true })
	draw(`Nothing due on ${brand.shortName}.`, { size: 10, muted: true })
	y -= 6
	draw(`Reference: ${input.reference}`, { size: 10, muted: true })
	if (input.issuedAt) draw(`Issued: ${input.issuedAt}`, { size: 10, muted: true })
	if (input.clientName) draw(`Client: ${input.clientName}`)
	if (input.enpName) draw(`Notary: ${input.enpName}`)
	y -= 6
	const lines = input.lines.length > 0 ? input.lines : [{ label: "Notarial service" }]
	const amountRight = 547
	const row = (label: string, amount: string, options?: { bold?: boolean }) => {
		const size = 11
		const face = options?.bold ? bold : font
		const clipped = label.length > 70 ? `${label.slice(0, 67)}...` : label
		page.drawText(clipped, { x: 48, y, size, font: face, color: ink })
		const amountWidth = face.widthOfTextAtSize(amount, size)
		page.drawText(amount, { x: amountRight - amountWidth, y, size, font: face, color: ink })
		y -= size + 8
	}

	draw("Description", { size: 10, bold: true, muted: true })
	for (const line of lines) {
		draw(line.label)
	}
	y -= 6
	row("Billing arrangement", php(input.externalPaidFeePhp))
	row(`Amount due on ${brand.shortName}`, php(0))
	y -= 4
	row("TOTAL", php(0), { bold: true })
	return pdf.save()
}

export function buildExternalPaidQuoteStatementCsv(input: ExternalPaidQuoteStatementInput): string {
	const lines = input.lines.length > 0 ? input.lines : [{ label: "Notarial service" }]
	const rows = [
		"Billing arrangement",
		`Reference,${escapeCsvField(input.reference)}`,
	]
	if (input.issuedAt) rows.push(`Issued,${escapeCsvField(input.issuedAt)}`)
	if (input.clientName) rows.push(`Client,${escapeCsvField(input.clientName)}`)
	if (input.enpName) rows.push(`Notary,${escapeCsvField(input.enpName)}`)
	rows.push("", "Description")
	for (const line of lines) {
		rows.push(escapeCsvField(line.label))
	}
	rows.push(
		"",
		"Line,Amount (PHP)",
		`Billing arrangement,${input.externalPaidFeePhp}`,
		`Amount due on ${brand.shortName},0`,
		"Total,0"
	)
	return rows.join("\n")
}

async function statementPdfBlob(input: ExternalPaidQuoteStatementInput): Promise<Blob> {
	const bytes = await buildExternalPaidQuoteStatementPdf(input)
	return new Blob([Uint8Array.from(bytes)], { type: "application/pdf" })
}

export async function viewExternalPaidQuoteStatement(
	input: ExternalPaidQuoteStatementInput,
	preview: Window
): Promise<void> {
	try {
		const blob = await statementPdfBlob(input)
		const url = URL.createObjectURL(blob)
		preview.location.href = url
		window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
	} catch (error) {
		preview.close()
		throw error
	}
}

function triggerBrowserDownload(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	URL.revokeObjectURL(url)
}

export function downloadExternalPaidQuoteStatementCsv(input: ExternalPaidQuoteStatementInput): void {
	const csv = buildExternalPaidQuoteStatementCsv(input)
	triggerBrowserDownload(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
		`${statementFilenameStem(input.reference)}.csv`
	)
}

export async function downloadExternalPaidQuoteStatement(
	input: ExternalPaidQuoteStatementInput
): Promise<void> {
	const blob = await statementPdfBlob(input)
	triggerBrowserDownload(blob, `${statementFilenameStem(input.reference)}.pdf`)
}

/** Whole pesos greater than zero, or null when the field is empty or invalid. */
export function parsePositiveWholePhp(value: string): number | null {
	const trimmed = value.trim()
	if (!/^\d+$/.test(trimmed)) return null
	const parsed = Number.parseInt(trimmed, 10)
	return parsed > 0 ? parsed : null
}
