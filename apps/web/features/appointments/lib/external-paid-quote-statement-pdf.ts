import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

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
	draw("Nothing due on QLegal.", { size: 10, muted: true })
	y -= 6
	draw(`Reference: ${input.reference}`, { size: 10, muted: true })
	if (input.issuedAt) draw(`Issued: ${input.issuedAt}`, { size: 10, muted: true })
	if (input.clientName) draw(`Client: ${input.clientName}`)
	if (input.enpName) draw(`Notary: ${input.enpName}`)
	y -= 6
	draw("Quoted acts", { bold: true })
	const lines = input.lines.length > 0 ? input.lines : [{ label: "Notarial service" }]
	for (const line of lines) {
		draw(line.label)
	}
	y -= 6
	draw(`Billing arrangement: ${php(input.externalPaidFeePhp)}`, { bold: true })
	draw("Amount due on QLegal: PHP 0", { bold: true })
	return pdf.save()
}

export async function downloadExternalPaidQuoteStatement(
	input: ExternalPaidQuoteStatementInput
): Promise<void> {
	const bytes = await buildExternalPaidQuoteStatementPdf(input)
	const blob = new Blob([Uint8Array.from(bytes)], { type: "application/pdf" })
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = `billing-arrangement-${input.reference}.pdf`
	anchor.click()
	URL.revokeObjectURL(url)
}

/** Whole pesos greater than zero, or null when the field is empty or invalid. */
export function parsePositiveWholePhp(value: string): number | null {
	const trimmed = value.trim()
	if (!/^\d+$/.test(trimmed)) return null
	const parsed = Number.parseInt(trimmed, 10)
	return parsed > 0 ? parsed : null
}
