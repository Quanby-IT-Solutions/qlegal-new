import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import {
	CLIENT_BILLING_PAYMENT_METHOD_LABELS,
	type ClientBillingStatementDetail,
} from "@repo/contracts"

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const MARGIN = 48
const LINE = 16
const FONT_XS = 8
const FONT_SM = 9
const FONT_MD = 10
const FONT_XL = 16

const INK = rgb(0.12, 0.12, 0.14)
const MUTED = rgb(0.42, 0.42, 0.48)
const BORDER = rgb(0.82, 0.82, 0.86)
const TOTAL_BG = rgb(0.94, 0.94, 0.97)

const AMOUNT_RIGHT = PAGE_WIDTH - MARGIN
const DATE_COL_WIDTH = 72

export function formatStatementAmount(amountPhp: number): string {
	const sign = amountPhp < 0 ? "-" : ""
	return `${sign}PHP ${Math.abs(amountPhp).toLocaleString("en-PH", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`
}

function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString("en-PH", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "short",
		day: "numeric",
	})
}

function truncateToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let trimmed = text
	while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}…`, size) > maxWidth) {
		trimmed = trimmed.slice(0, -1)
	}
	return `${trimmed}…`
}

class StatementPdfWriter {
	private page: PDFPage
	y: number

	constructor(
		private readonly pdf: PDFDocument,
		readonly regular: PDFFont,
		readonly bold: PDFFont
	) {
		this.page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
		this.y = PAGE_HEIGHT - MARGIN
	}

	/** Starts a new page when fewer than `needed` points remain above the bottom margin. */
	ensureSpace(needed: number) {
		if (this.y - needed >= MARGIN) return
		this.page = this.pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
		this.y = PAGE_HEIGHT - MARGIN
	}

	text(text: string, x: number, opts?: { size?: number; bold?: boolean; muted?: boolean }) {
		this.page.drawText(text, {
			x,
			y: this.y,
			size: opts?.size ?? FONT_SM,
			font: opts?.bold ? this.bold : this.regular,
			color: opts?.muted ? MUTED : INK,
		})
	}

	rightText(text: string, right: number, opts?: { size?: number; bold?: boolean; muted?: boolean }) {
		const font = opts?.bold ? this.bold : this.regular
		const size = opts?.size ?? FONT_SM
		this.text(text, right - font.widthOfTextAtSize(text, size), opts)
	}

	divider() {
		this.page.drawLine({
			start: { x: MARGIN, y: this.y },
			end: { x: PAGE_WIDTH - MARGIN, y: this.y },
			thickness: 0.75,
			color: BORDER,
		})
	}

	totalBand(height: number) {
		this.page.drawRectangle({
			x: MARGIN - 4,
			y: this.y - 8,
			width: PAGE_WIDTH - MARGIN * 2 + 8,
			height,
			color: TOTAL_BG,
			borderColor: BORDER,
			borderWidth: 0.5,
		})
	}

	metaRow(label: string, value: string) {
		this.ensureSpace(LINE)
		this.text(label, MARGIN, { muted: true })
		this.text(value, MARGIN + 110)
		this.y -= LINE
	}

	amountRow(label: string, amountPhp: number, opts?: { bold?: boolean; date?: string }) {
		this.ensureSpace(LINE)
		const labelX = opts?.date ? MARGIN + DATE_COL_WIDTH : MARGIN
		if (opts?.date) this.text(opts.date, MARGIN, { muted: true })
		const maxLabel = AMOUNT_RIGHT - labelX - 110
		const font = opts?.bold ? this.bold : this.regular
		this.text(truncateToWidth(label, font, FONT_SM, maxLabel), labelX, { bold: opts?.bold })
		this.rightText(formatStatementAmount(amountPhp), AMOUNT_RIGHT, { bold: opts?.bold })
		this.y -= LINE
	}

	sectionHeading(title: string) {
		this.ensureSpace(LINE * 3)
		this.y -= 8
		this.divider()
		this.y -= 18
		this.text(title, MARGIN, { bold: true, size: FONT_MD })
		this.y -= LINE + 2
	}
}

/** Builds the statement of account PDF the client or ENP downloads. */
export async function buildStatementPdf(detail: ClientBillingStatementDetail): Promise<Uint8Array> {
	const { account, statement, charges, payments } = detail
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const w = new StatementPdfWriter(pdf, regular, bold)

	w.text("QUANBY LEGAL", MARGIN, { bold: true, size: FONT_XL })
	w.rightText("STATEMENT OF ACCOUNT", AMOUNT_RIGHT, { bold: true, size: FONT_MD })
	w.y -= LINE + 4
	w.text(`Billing period: ${statement.periodLabel}`, MARGIN, { muted: true })
	w.y -= LINE * 2

	w.metaRow("Statement no.", statement.id.replace(/-/g, "").slice(0, 12).toUpperCase())
	w.metaRow("Billed to", account.clientName)
	if (account.clientEmail) w.metaRow("Email", account.clientEmail)
	w.metaRow("Notary", account.enpName)
	w.metaRow("Issued", formatDate(statement.issuedAt))
	w.metaRow("Due", formatDate(statement.dueAt))
	w.metaRow("Terms", `${account.termsDays} days`)

	w.sectionHeading("Charges this period")
	const activeCharges = charges.filter(charge => !charge.voidedAt)
	if (activeCharges.length === 0) {
		w.text("No charges", MARGIN, { muted: true })
		w.y -= LINE
	}
	for (const charge of activeCharges) {
		w.amountRow(
			charge.kind === "adjustment" ? `Adjustment: ${charge.description}` : charge.description,
			charge.amountPhp,
			{ date: formatDate(charge.chargedAt) }
		)
	}

	const confirmedPayments = payments.filter(payment => payment.status === "confirmed")
	if (confirmedPayments.length > 0) {
		w.sectionHeading("Payments received")
		for (const payment of confirmedPayments) {
			const method = CLIENT_BILLING_PAYMENT_METHOD_LABELS[payment.method]
			const label = payment.referenceNo ? `${method} (ref. ${payment.referenceNo})` : method
			w.amountRow(label, -payment.amountPhp, {
				date: formatDate(payment.confirmedAt ?? payment.createdAt),
			})
		}
	}

	w.sectionHeading("Summary")
	w.amountRow("New charges", statement.newChargesPhp)
	w.amountRow("Payments received", -statement.paymentsPhp)
	w.ensureSpace(32)
	w.y -= 8
	w.totalBand(24)
	w.amountRow("BALANCE DUE", statement.balancePhp, { bold: true })
	w.y -= 12
	if (statement.previousBalancePhp > 0) {
		w.ensureSpace(LINE)
		w.text(
			`Unpaid balance from earlier statements (billed separately): ${formatStatementAmount(statement.previousBalancePhp)}`,
			MARGIN,
			{ size: FONT_XS, muted: true }
		)
		w.y -= LINE
	}

	if (detail.enpPaymentDetails) {
		const pay = detail.enpPaymentDetails
		w.sectionHeading("How to pay")
		w.metaRow("Method", CLIENT_BILLING_PAYMENT_METHOD_LABELS[pay.method])
		if (pay.bankName) w.metaRow("Bank", pay.bankName)
		w.metaRow("Account name", pay.accountName)
		w.metaRow(pay.method === "bank_transfer" ? "Account no." : "Mobile no.", pay.accountNumber)
		if (pay.instructions) w.metaRow("Instructions", pay.instructions)
	}

	w.ensureSpace(LINE * 2)
	w.y -= LINE
	w.text(
		"Submit proof of payment from your Billing statements page so your notary can confirm it.",
		MARGIN,
		{ size: FONT_XS, muted: true }
	)

	return pdf.save()
}

export function statementPdfFilename(detail: ClientBillingStatementDetail): string {
	const period = detail.statement.periodStart.slice(0, 7)
	return `statement-of-account-${period}-${detail.statement.id.slice(0, 8)}.pdf`
}

export async function downloadStatementPdf(detail: ClientBillingStatementDetail): Promise<void> {
	const bytes = await buildStatementPdf(detail)
	const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }))
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = statementPdfFilename(detail)
	anchor.rel = "noopener"
	document.body.appendChild(anchor)
	anchor.click()
	anchor.remove()
	URL.revokeObjectURL(url)
}
