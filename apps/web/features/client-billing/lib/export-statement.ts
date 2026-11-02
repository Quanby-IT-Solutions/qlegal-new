import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import { brand } from "@/core/brand/brand"

export type BillingStatementPdfInput = {
	periodLabel: string
	clientName: string
	enpName: string
	charges: { description: string; amountPhp: number }[]
	arrangementPhp: number
}

function php(amount: number): string {
	return `PHP ${amount.toLocaleString("en-PH")}`
}

export async function buildBillingStatementPdf(
	input: BillingStatementPdfInput
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage([595.28, 841.89])
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	let y = 800

	const draw = (text: string, size = 11, weight: "regular" | "bold" = "regular") => {
		page.drawText(text, {
			x: 48,
			y,
			size,
			font: weight === "bold" ? bold : font,
			color: rgb(0.1, 0.1, 0.12),
		})
		y -= size + 8
	}

	draw("Billing statement", 18, "bold")
	draw(input.periodLabel, 12)
	y -= 8
	draw(`Notary: ${input.enpName}`)
	draw(`Client: ${input.clientName}`)
	y -= 8
	draw(`Paid outside ${brand.shortName}`, 12, "bold")
	for (const charge of input.charges) {
		draw(`${charge.description} — ${php(charge.amountPhp)}`)
	}
	y -= 4
	draw(`Arrangement total: ${php(input.arrangementPhp)}`, 12, "bold")
	draw(`Amount due on ${brand.shortName}: PHP 0`, 12, "bold")
	return pdf.save()
}

export function billingStatementCsv(input: BillingStatementPdfInput): string {
	const rows = [
		["Period", input.periodLabel],
		["Notary", input.enpName],
		["Client", input.clientName],
		["Description", "Amount paid outside (PHP)"],
		...input.charges.map(charge => [charge.description, String(charge.amountPhp)]),
		["Arrangement total", String(input.arrangementPhp)],
		[`Amount due on ${brand.shortName}`, "0"],
	]
	return rows.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n")
}
