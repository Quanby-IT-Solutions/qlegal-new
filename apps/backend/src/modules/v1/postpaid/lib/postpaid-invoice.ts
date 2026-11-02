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
	/** Approved waive: keep the line at 0 postpaid with a Waived note. */
	waived?: boolean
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

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 40
const LINE = 16
const FONT_XS = 8
const FONT_SM = 9
const FONT_MD = 10
const FONT_XL = 16
const AMOUNT_SIZE = FONT_SM

const INK = rgb(0.12, 0.12, 0.14)
const MUTED = rgb(0.42, 0.42, 0.48)
const BORDER = rgb(0.82, 0.82, 0.86)
const TOTAL_BG = rgb(0.94, 0.94, 0.97)

type InvoiceLayout = {
	pageWidth: number
	margin: number
	contentWidth: number
	amountRight: number
	metaValueX: number
	labelMaxWidth: number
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

function formatAmountValue(amount: number): string {
	return amount.toLocaleString("en-PH", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})
}

export function postpaidInvoiceFilenameStem(periodMonth: string): string {
	return `qlegal-postpaid-invoice-${periodMonth}`
}

function lineDetails(item: PostpaidInvoiceLine): string {
	const parts = [item.appointmentTitle, item.clientName].filter(
		(part): part is string => Boolean(part && part.trim())
	)
	return parts.join(" · ")
}

function invoiceChargeLabel(item: PostpaidInvoiceLine): string {
	return item.waived ? `${item.chargeLabel} (Waived)` : item.chargeLabel
}

/** Receipt-like CSV: label/value meta, short usage table, summary totals. */
export function buildPostpaidInvoiceCsv(invoice: PostpaidInvoicePayload): string {
	const title = `${invoice.brand.shortName} postpaid Qredit invoice`
	const metaRows: Array<Array<string | number | null>> = [
		[title],
		[],
		["Seller", invoice.brand.operator],
		["Support", invoice.brand.supportEmail],
		["Bill to", invoice.billToName],
		...(invoice.billToEmail ? [["Email", invoice.billToEmail] as Array<string | number | null>] : []),
		...(invoice.billToFirm ? [["Firm", invoice.billToFirm] as Array<string | number | null>] : []),
		["Invoice #", invoice.invoiceNumber],
		["Period", invoice.periodLabel],
		["Status", STATUS_LABEL[invoice.status]],
		["Issued", formatInvoiceDate(invoice.issuedAt)],
		["Due", formatInvoiceDate(invoice.dueAt)],
		...(invoice.paidAt
			? [["Paid", formatInvoiceDate(invoice.paidAt)] as Array<string | number | null>]
			: []),
		["Amount paid (PHP)", invoice.amountPaidPhp],
		["Amount remaining (PHP)", invoice.amountRemainingPhp],
		[],
		["Date", "Charge", "Details", "Postpaid Qredits", "PHP"],
	]

	const usageRows = invoice.lines.map(item => [
		formatLineDate(item.createdAt),
		invoiceChargeLabel(item),
		lineDetails(item),
		item.postpaidTokens,
		item.postpaidPhp,
	])

	const summaryRows: Array<Array<string | number | null>> = [
		[],
		["Subtotal", invoice.subtotalPhp],
		["VAT (12%)", invoice.vatPhp],
		[`TOTAL (${invoice.usageTokens} Qredits)`, invoice.amountPhp],
	]

	const lines = [...metaRows, ...usageRows, ...summaryRows].map(row =>
		row.map(csvCell).join(",")
	)

	return `${lines.join("\n")}\n`
}

function createLayout(regular: PDFFont): InvoiceLayout {
	const contentWidth = PAGE_WIDTH - MARGIN * 2
	const amountRight = PAGE_WIDTH - MARGIN
	const amountColWidth = regular.widthOfTextAtSize("PHP 9,999,999.99", AMOUNT_SIZE) + 4
	const labelMaxWidth = contentWidth - amountColWidth - 8
	const metaLabels = [
		"Invoice #",
		"Period",
		"Status",
		"Issued",
		"Due",
		"Paid",
		"Bill to",
		"Firm",
		"Email",
		"Seller",
		"Support",
		"Amount paid",
		"Amount remaining",
	]
	const metaLabelCol =
		Math.max(...metaLabels.map(label => regular.widthOfTextAtSize(label, FONT_SM))) + 14
	return {
		pageWidth: PAGE_WIDTH,
		margin: MARGIN,
		contentWidth,
		amountRight,
		metaValueX: MARGIN + metaLabelCol,
		labelMaxWidth,
	}
}

function truncateToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let trimmed = text
	while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}…`, size) > maxWidth) {
		trimmed = trimmed.slice(0, -1)
	}
	return `${trimmed}…`
}

function drawDivider(page: PDFPage, y: number, dashed = false) {
	const x1 = MARGIN
	const x2 = PAGE_WIDTH - MARGIN
	if (dashed) {
		for (let x = x1; x < x2; x += 6) {
			page.drawLine({
				start: { x, y },
				end: { x: Math.min(x + 3, x2), y },
				thickness: 0.5,
				color: BORDER,
			})
		}
		return
	}
	page.drawLine({
		start: { x: x1, y },
		end: { x: x2, y },
		thickness: 0.75,
		color: BORDER,
	})
}

function drawCentered(
	page: PDFPage,
	font: PDFFont,
	text: string,
	y: number,
	size: number,
	color = INK
) {
	const textWidth = font.widthOfTextAtSize(text, size)
	page.drawText(text, {
		x: (PAGE_WIDTH - textWidth) / 2,
		y,
		size,
		font,
		color,
	})
}

function drawMetaRow(
	page: PDFPage,
	font: PDFFont,
	label: string,
	value: string,
	y: number,
	layout: InvoiceLayout
) {
	page.drawText(label, {
		x: layout.margin,
		y,
		size: FONT_SM,
		font,
		color: MUTED,
	})
	const valueMaxWidth = layout.pageWidth - layout.margin - layout.metaValueX
	const displayValue = truncateToWidth(value, font, FONT_SM, valueMaxWidth)
	page.drawText(displayValue, {
		x: layout.metaValueX,
		y,
		size: FONT_SM,
		font,
		color: INK,
	})
}

function drawAmountValue(
	page: PDFPage,
	font: PDFFont,
	amount: number,
	y: number,
	amountRight: number
) {
	const prefix = "PHP "
	const value = formatAmountValue(amount)
	const prefixWidth = font.widthOfTextAtSize(prefix, AMOUNT_SIZE)
	const valueWidth = font.widthOfTextAtSize(value, AMOUNT_SIZE)
	const valueX = amountRight - valueWidth
	page.drawText(prefix, {
		x: valueX - prefixWidth,
		y,
		size: AMOUNT_SIZE,
		font,
		color: INK,
	})
	page.drawText(value, {
		x: valueX,
		y,
		size: AMOUNT_SIZE,
		font,
		color: INK,
	})
}

function drawAmountRow(
	page: PDFPage,
	font: PDFFont,
	boldFont: PDFFont,
	label: string,
	amount: number,
	y: number,
	layout: InvoiceLayout,
	opts?: { boldLabel?: boolean; mutedLabel?: boolean }
) {
	const labelFont = opts?.boldLabel ? boldFont : font
	const labelSize = opts?.boldLabel ? FONT_MD : FONT_SM
	const labelColor = opts?.mutedLabel ? MUTED : INK
	const labelText = truncateToWidth(label, labelFont, labelSize, layout.labelMaxWidth)
	page.drawText(labelText, {
		x: layout.margin,
		y,
		size: labelSize,
		font: labelFont,
		color: labelColor,
	})
	drawAmountValue(page, font, amount, y, layout.amountRight)
}

function drawPageFrame(page: PDFPage) {
	page.drawRectangle({
		x: 12,
		y: 12,
		width: PAGE_WIDTH - 24,
		height: PAGE_HEIGHT - 24,
		borderColor: BORDER,
		borderWidth: 1,
	})
}

async function buildPostpaidInvoicePdfBytes(invoice: PostpaidInvoicePayload): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const layout = createLayout(font)

	let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
	drawPageFrame(page)
	let y = PAGE_HEIGHT - MARGIN - 8

	const ensureSpace = (needed: number) => {
		if (y - needed >= MARGIN + 24) return
		page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
		drawPageFrame(page)
		y = PAGE_HEIGHT - MARGIN - 8
	}

	drawCentered(page, bold, invoice.brand.shortName.toUpperCase(), y - 4, FONT_XL)
	drawCentered(page, font, "Postpaid Qredit Invoice", y - 22, FONT_MD, MUTED)
	y -= 48

	const metaRows: Array<[string, string]> = [
		["Invoice #", invoice.invoiceNumber],
		["Period", invoice.periodLabel],
		["Status", STATUS_LABEL[invoice.status]],
	]
	if (invoice.issuedAt) metaRows.push(["Issued", formatInvoiceDate(invoice.issuedAt)])
	if (invoice.dueAt) metaRows.push(["Due", formatInvoiceDate(invoice.dueAt)])
	if (invoice.paidAt) metaRows.push(["Paid", formatInvoiceDate(invoice.paidAt)])
	metaRows.push(["Bill to", invoice.billToName])
	if (invoice.billToFirm) metaRows.push(["Firm", invoice.billToFirm])
	if (invoice.billToEmail) metaRows.push(["Email", invoice.billToEmail])
	metaRows.push(["Seller", invoice.brand.operator], ["Support", invoice.brand.supportEmail])
	if (invoice.amountPaidPhp > 0) {
		metaRows.push(["Amount paid", `PHP ${formatAmountValue(invoice.amountPaidPhp)}`])
	}
	if (
		invoice.amountRemainingPhp > 0 &&
		invoice.status !== "settled" &&
		invoice.status !== "void"
	) {
		metaRows.push(["Amount remaining", `PHP ${formatAmountValue(invoice.amountRemainingPhp)}`])
	}

	for (const [label, value] of metaRows) {
		ensureSpace(LINE)
		drawMetaRow(page, font, label, value, y, layout)
		y -= LINE
	}

	y -= 6
	ensureSpace(LINE * 3)
	drawDivider(page, y)
	y -= 16

	const colDate = MARGIN
	const colCharge = MARGIN + 108
	const colAppt = MARGIN + 220
	const colTokens = PAGE_WIDTH - MARGIN - 130

	const drawTableHeader = () => {
		ensureSpace(LINE + 8)
		page.drawText("Date", { x: colDate, y, size: FONT_SM, font: bold, color: MUTED })
		page.drawText("Charge", { x: colCharge, y, size: FONT_SM, font: bold, color: MUTED })
		page.drawText("Appointment / Client", {
			x: colAppt,
			y,
			size: FONT_SM,
			font: bold,
			color: MUTED,
		})
		page.drawText("Qredits", { x: colTokens, y, size: FONT_SM, font: bold, color: MUTED })
		const amountHeader = "Amount"
		const amountWidth = bold.widthOfTextAtSize(amountHeader, FONT_SM)
		page.drawText(amountHeader, {
			x: layout.amountRight - amountWidth,
			y,
			size: FONT_SM,
			font: bold,
			color: MUTED,
		})
		y -= LINE
		drawDivider(page, y, true)
		y -= 14
	}

	drawTableHeader()

	if (invoice.lines.length === 0) {
		ensureSpace(LINE)
		page.drawText("No postpaid charges in this period.", {
			x: MARGIN,
			y,
			size: FONT_SM,
			font,
			color: MUTED,
		})
		y -= LINE
	} else {
		for (const line of invoice.lines) {
			ensureSpace(LINE + 4)
			const dateText = truncateToWidth(formatLineDate(line.createdAt), font, FONT_XS, 100)
			page.drawText(dateText, { x: colDate, y, size: FONT_XS, font, color: INK })
			page.drawText(truncateToWidth(invoiceChargeLabel(line), font, FONT_XS, 100), {
				x: colCharge,
				y,
				size: FONT_XS,
				font,
				color: INK,
			})
			const apptParts = [line.appointmentTitle, line.clientName].filter(Boolean).join(" · ")
			page.drawText(truncateToWidth(apptParts || "—", font, FONT_XS, 160), {
				x: colAppt,
				y,
				size: FONT_XS,
				font,
				color: INK,
			})
			page.drawText(String(line.postpaidTokens), {
				x: colTokens,
				y,
				size: FONT_XS,
				font,
				color: INK,
			})
			drawAmountValue(page, font, line.postpaidPhp, y, layout.amountRight)
			y -= LINE
		}
	}

	y -= 8
	ensureSpace(LINE * 8)
	drawDivider(page, y)
	y -= 16
	drawCentered(page, bold, "Summary", y, FONT_SM, MUTED)
	y -= LINE + 4

	drawAmountRow(page, font, bold, "Subtotal", invoice.subtotalPhp, y, layout, {
		mutedLabel: true,
	})
	y -= LINE
	drawAmountRow(page, font, bold, "VAT (12%)", invoice.vatPhp, y, layout, { mutedLabel: true })
	y -= LINE + 8

	ensureSpace(36)
	const totalRowHeight = 24
	page.drawRectangle({
		x: layout.margin - 2,
		y: y - 8,
		width: layout.contentWidth + 4,
		height: totalRowHeight,
		color: TOTAL_BG,
		borderColor: BORDER,
		borderWidth: 0.5,
	})
	drawAmountRow(
		page,
		font,
		bold,
		`TOTAL (${invoice.usageTokens} Qredits)`,
		invoice.amountPhp,
		y,
		layout,
		{ boldLabel: true }
	)
	y -= totalRowHeight + 16

	ensureSpace(40)
	drawDivider(page, y)
	y -= 16
	const footerLines = [
		`Thank you for using ${invoice.brand.shortName}.`,
		"This invoice summarizes postpaid Qredit usage for the period.",
		"Keep for your records.",
	]
	for (const line of footerLines) {
		ensureSpace(14)
		drawCentered(page, font, line, y, FONT_XS, MUTED)
		y -= 12
	}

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
