import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"

import type { Brand, PostpaidStatementStatus } from "@repo/contracts"

export type PostpaidInvoiceLine = {
	createdAt: string
	chargeLabel: string
	appointmentTitle: string | null
	clientName: string | null
	totalTokens: number
	coveredByBalanceTokens: number
	postpaidTokens: number
	postpaidPhp: number
}

export type PostpaidInvoicePayload = {
	brand: Brand
	invoiceNumber: string
	periodLabel: string
	periodMonth: string
	status: PostpaidStatementStatus
	issuedAt: string | null
	dueAt: string | null
	paidAt: string | null
	usageTokens: number
	subtotalPhp: number
	vatPhp: number
	amountPhp: number
	amountPaidPhp: number
	amountRemainingPhp: number
	billToName: string
	billToEmail: string | null
	billToFirm: string | null
	lines: PostpaidInvoiceLine[]
}

const STATUS_LABEL: Record<PostpaidStatementStatus, string> = {
	pending_issue: "Preparing",
	issued: "Awaiting payment",
	overdue: "Overdue",
	paid: "Paid · settling",
	settled: "Paid",
	void: "Void",
}

function csvCell(value: string | number | null): string {
	const s = value === null ? "" : String(value)
	return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

function formatInvoiceDate(iso: string | null): string {
	if (!iso) return ""
	return new Date(iso).toLocaleDateString("en-PH", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

function formatLineDate(iso: string): string {
	return new Date(iso).toLocaleString("en-PH", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: "Asia/Manila",
	})
}

function php(amount: number): string {
	return `PHP ${amount.toLocaleString("en-PH")}`
}

export function postpaidInvoiceFilenameStem(periodMonth: string): string {
	return `qlegal-postpaid-invoice-${periodMonth}`
}

export function buildPostpaidInvoiceCsv(invoice: PostpaidInvoicePayload): string {
	const title = `${invoice.brand.shortName} postpaid Qredit invoice`
	const headerRows = [
		[title],
		["Seller", invoice.brand.operator],
		["Product", invoice.brand.shortName],
		["Support", invoice.brand.supportEmail],
		["Bill to", invoice.billToName],
		...(invoice.billToEmail ? [["Email", invoice.billToEmail]] : []),
		...(invoice.billToFirm ? [["Firm", invoice.billToFirm]] : []),
		["Invoice #", invoice.invoiceNumber],
		["Period", invoice.periodLabel],
		["Status", STATUS_LABEL[invoice.status]],
		["Issued", formatInvoiceDate(invoice.issuedAt)],
		["Due", formatInvoiceDate(invoice.dueAt)],
		...(invoice.paidAt ? [["Paid", formatInvoiceDate(invoice.paidAt)]] : []),
		["Amount paid (PHP)", invoice.amountPaidPhp],
		["Amount remaining (PHP)", invoice.amountRemainingPhp],
		[],
		[
			"Date",
			"Charge",
			"Appointment",
			"Client",
			"Total Qredits",
			"Covered by balance",
			"Postpaid Qredits",
			"Postpaid PHP",
		],
	]

	const lines = [
		...headerRows.map(row => row.map(csvCell).join(",")),
		...invoice.lines.map(item =>
			[
				item.createdAt,
				item.chargeLabel,
				item.appointmentTitle,
				item.clientName,
				item.totalTokens,
				item.coveredByBalanceTokens,
				item.postpaidTokens,
				item.postpaidPhp,
			]
				.map(csvCell)
				.join(",")
		),
		["", "Subtotal", "", "", "", "", "", invoice.subtotalPhp].map(csvCell).join(","),
		["", "VAT (12%)", "", "", "", "", "", invoice.vatPhp].map(csvCell).join(","),
		["", "Total", "", "", "", "", invoice.usageTokens, invoice.amountPhp].map(csvCell).join(","),
	]

	return `${lines.join("\n")}\n`
}

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN_X = 48
const MARGIN_BOTTOM = 56
const ROW_GAP = 14

async function buildPostpaidInvoicePdfBytes(invoice: PostpaidInvoicePayload): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const ink = rgb(0.12, 0.12, 0.12)
	const muted = rgb(0.4, 0.4, 0.4)

	let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
	let y = PAGE_HEIGHT - 56

	const ensureSpace = (needed: number) => {
		if (y - needed >= MARGIN_BOTTOM) return
		page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
		y = PAGE_HEIGHT - 56
	}

	const draw = (
		text: string,
		options?: { size?: number; bold?: boolean; muted?: boolean; x?: number }
	) => {
		const size = options?.size ?? 10
		ensureSpace(size + 4)
		const clipped = text.length > 95 ? `${text.slice(0, 92)}...` : text
		page.drawText(clipped, {
			x: options?.x ?? MARGIN_X,
			y,
			size,
			font: options?.bold ? bold : font,
			color: options?.muted ? muted : ink,
		})
		y -= size + 6
	}

	const drawRight = (text: string, size: number, face: PDFFont, targetPage: PDFPage, atY: number) => {
		const width = face.widthOfTextAtSize(text, size)
		targetPage.drawText(text, {
			x: PAGE_WIDTH - MARGIN_X - width,
			y: atY,
			size,
			font: face,
			color: ink,
		})
	}

	draw(`${invoice.brand.shortName} postpaid Qredit invoice`, { size: 16, bold: true })
	y -= 4
	draw(`Seller: ${invoice.brand.operator}`, { size: 10, muted: true })
	draw(`Support: ${invoice.brand.supportEmail}`, { size: 10, muted: true })
	y -= 4
	draw(`Bill to: ${invoice.billToName}`, { bold: true })
	if (invoice.billToFirm) draw(`Firm: ${invoice.billToFirm}`)
	if (invoice.billToEmail) draw(`Email: ${invoice.billToEmail}`, { muted: true })
	y -= 4
	draw(`Invoice #: ${invoice.invoiceNumber}`)
	draw(`Period: ${invoice.periodLabel}`)
	draw(`Status: ${STATUS_LABEL[invoice.status]}`)
	if (invoice.issuedAt) draw(`Issued: ${formatInvoiceDate(invoice.issuedAt)}`)
	if (invoice.dueAt) draw(`Due: ${formatInvoiceDate(invoice.dueAt)}`)
	if (invoice.paidAt) draw(`Paid: ${formatInvoiceDate(invoice.paidAt)}`)
	if (invoice.amountPaidPhp > 0) {
		draw(`Amount paid: ${php(invoice.amountPaidPhp)}`)
	}
	if (invoice.amountRemainingPhp > 0 && invoice.status !== "settled" && invoice.status !== "void") {
		draw(`Amount remaining: ${php(invoice.amountRemainingPhp)}`)
	}
	y -= 8

	const colDate = MARGIN_X
	const colCharge = 130
	const colAppt = 250
	const colTokens = 400
	const colAmount = PAGE_WIDTH - MARGIN_X

	const drawTableHeader = () => {
		ensureSpace(ROW_GAP + 4)
		page.drawText("Date", { x: colDate, y, size: 9, font: bold, color: muted })
		page.drawText("Charge", { x: colCharge, y, size: 9, font: bold, color: muted })
		page.drawText("Appointment / Client", { x: colAppt, y, size: 9, font: bold, color: muted })
		page.drawText("Qredits", { x: colTokens, y, size: 9, font: bold, color: muted })
		const amountLabel = "Amount"
		const amountWidth = bold.widthOfTextAtSize(amountLabel, 9)
		page.drawText(amountLabel, {
			x: colAmount - amountWidth,
			y,
			size: 9,
			font: bold,
			color: muted,
		})
		y -= ROW_GAP
	}

	draw("Usage", { size: 11, bold: true })
	drawTableHeader()

	if (invoice.lines.length === 0) {
		draw("No postpaid charges in this period.", { muted: true })
	} else {
		for (const line of invoice.lines) {
			ensureSpace(ROW_GAP * 2)
			const dateText = formatLineDate(line.createdAt)
			page.drawText(dateText.length > 18 ? `${dateText.slice(0, 15)}...` : dateText, {
				x: colDate,
				y,
				size: 8,
				font,
				color: ink,
			})
			const charge =
				line.chargeLabel.length > 18 ? `${line.chargeLabel.slice(0, 15)}...` : line.chargeLabel
			page.drawText(charge, { x: colCharge, y, size: 8, font, color: ink })
			const apptParts = [line.appointmentTitle, line.clientName].filter(Boolean).join(" · ")
			const appt = apptParts.length > 28 ? `${apptParts.slice(0, 25)}...` : apptParts || "—"
			page.drawText(appt, { x: colAppt, y, size: 8, font, color: ink })
			page.drawText(String(line.postpaidTokens), { x: colTokens, y, size: 8, font, color: ink })
			drawRight(php(line.postpaidPhp), 8, font, page, y)
			y -= ROW_GAP
		}
	}

	y -= 10
	ensureSpace(ROW_GAP * 5)
	const totals: Array<{ label: string; value: string; strong?: boolean }> = [
		{ label: "Subtotal", value: php(invoice.subtotalPhp) },
		{ label: "VAT (12%)", value: php(invoice.vatPhp) },
		{
			label: `Total (${invoice.usageTokens} Qredits)`,
			value: php(invoice.amountPhp),
			strong: true,
		},
	]
	for (const row of totals) {
		ensureSpace(ROW_GAP)
		const face = row.strong ? bold : font
		page.drawText(row.label, { x: colAppt, y, size: 10, font: face, color: ink })
		drawRight(row.value, 10, face, page, y)
		y -= ROW_GAP
	}

	y -= 12
	draw(`Thank you for using ${invoice.brand.shortName}.`, { size: 9, muted: true })

	return pdf.save()
}

export async function buildPostpaidInvoicePdf(
	invoice: PostpaidInvoicePayload
): Promise<{ filename: string; pdfBase64: string }> {
	const bytes = await buildPostpaidInvoicePdfBytes(invoice)
	return {
		filename: `${postpaidInvoiceFilenameStem(invoice.periodMonth)}.pdf`,
		pdfBase64: Buffer.from(bytes).toString("base64"),
	}
}

export function buildPostpaidInvoiceCsvExport(
	invoice: PostpaidInvoicePayload
): { filename: string; csv: string } {
	return {
		filename: `${postpaidInvoiceFilenameStem(invoice.periodMonth)}.csv`,
		csv: buildPostpaidInvoiceCsv(invoice),
	}
}
