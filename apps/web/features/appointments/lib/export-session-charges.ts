import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import type {
	AppointmentAttachment,
	MeetingFeeBreakdown,
	MeetingPaymentStatus,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { env } from "@/env"

export interface SessionChargesLineItem {
	name: string
	notarialFeePhp: number | null
}

export interface SessionChargesExportInput {
	appointmentId: string
	appointmentTitle?: string
	isConsultation?: boolean
	lineItems: SessionChargesLineItem[]
	breakdown?: MeetingFeeBreakdown
	/** TLPE brand label used for payment (e.g. Visa, GCash, QR Ph). */
	paymentOption?: string | null
	settlementStatus?: "pending" | "settled" | "cancelled" | "not_applicable" | null
	settlementDueAt?: string | null
	settledAt?: string | null
	/** Client's payment reference for quotes paid directly to the notary. */
	externalReferenceNo?: string | null
	/** Fee already paid outside QLegal when the platform total is ₱0. */
	billingArrangementFeePhp?: number | null
	/** Set when the client's proof of a direct payment should be appended to the PDF. */
	proofSource?: { appointmentId: string } | null
	/** Every succeeded session payment, including a later ₱50 checkout. */
	payments?: SessionChargePayment[]
	/** Extra 30-minute blocks already paid, in pesos. */
	extensionFeePhp?: number | null
	/** Direct-payment proofs to append, one page set per payment. */
	proofSources?: SessionChargeProofSource[]
}

export interface SessionChargePayment {
	amountPhp: number
	paymentOption?: string | null
	referenceNo?: string | null
	paidAt?: string | null
}

export interface SessionChargeProofSource {
	appointmentId: string
	intentId?: string
	referenceNo?: string | null
}

export interface QuotePaymentProofFile {
	bytes: Uint8Array
	mimeType: string
	referenceNo?: string | null
}

/** Receipt downloads are allowed after successful online payment, cash settlement, or a completed ₱0 session. */
export function canDownloadSessionChargesReceipt(
	paymentStatus?: MeetingPaymentStatus | null,
	options?: { allowZeroTotal?: boolean }
): boolean {
	if (!paymentStatus?.paid) return false
	const totalFeePhp = paymentStatus.totalFeePhp ?? 0
	if (totalFeePhp < 0) return false
	if (totalFeePhp === 0 && !options?.allowZeroTotal) return false
	if (paymentStatus.required && paymentStatus.status !== "succeeded") return false
	return true
}

function breakdownExportRows(
	breakdown: MeetingFeeBreakdown,
	extensionFeePhp = 0,
	isConsultation = false
): [string, number][] {
	const enpFeeLabel = isConsultation ? "ENP Consultation Fee" : "ENP notarial act fee"
	const extra = Math.max(0, Math.floor(extensionFeePhp))
	const platformFee = Math.max(0, breakdown.qreditsFeePhp - extra)
	const rows: [string, number][] = [
		[enpFeeLabel, breakdown.notarialFeePhp],
		["Platform fee", platformFee],
	]
	if (extra > 0) rows.push(["Extra meeting time", extra])
	rows.push(["Processing fee", breakdown.processingFeePhp], ["VAT (12%)", breakdown.vatPhp])
	const visible = rows.filter(([, amount]) => amount > 0)
	if (visible.length > 0) return visible
	return [[`${enpFeeLabel} (billing arrangement)`, breakdown.notarialFeePhp]]
}

export function buildSessionChargesExportInput(
	appointmentId: string,
	appointmentTitle: string | undefined,
	attachments: AppointmentAttachment[],
	paymentStatus: MeetingPaymentStatus | null | undefined,
	options?: {
		allowZeroTotal?: boolean
		billingArrangementFeePhp?: number | null
		isConsultation?: boolean
	}
): SessionChargesExportInput | null {
	if (!canDownloadSessionChargesReceipt(paymentStatus, options)) return null
	const billingArrangementFeePhp =
		typeof options?.billingArrangementFeePhp === "number" && options.billingArrangementFeePhp > 0
			? Math.floor(options.billingArrangementFeePhp)
			: null
	const payments: SessionChargePayment[] = (paymentStatus?.sessionPayments ?? []).map(payment => ({
		amountPhp: payment.amountPhp,
		paymentOption: payment.paymentOption,
		referenceNo: payment.referenceNo,
		paidAt: payment.paidAt,
	}))
	const proofSource = paymentStatus?.externalPayment?.hasProof ? { appointmentId } : null
	const sessionProofs = (paymentStatus?.sessionPayments ?? [])
		.filter(payment => payment.hasProof)
		.map(payment => ({
			appointmentId,
			intentId: payment.intentId,
			referenceNo: payment.referenceNo,
		}))
	return {
		appointmentId,
		appointmentTitle,
		isConsultation: options?.isConsultation,
		lineItems: lineItemsFromAttachments(attachments),
		breakdown: paymentStatus?.breakdown,
		paymentOption:
			(paymentStatus?.totalFeePhp ?? 0) === 0
				? "Billing arrangement"
				: (paymentStatus?.selectedPaymentBrand ?? null),
		settlementStatus: paymentStatus?.settlementStatus ?? null,
		settlementDueAt: paymentStatus?.settlementDueAt ?? null,
		settledAt: paymentStatus?.settledAt ?? null,
		externalReferenceNo: paymentStatus?.externalPayment?.referenceNo ?? null,
		billingArrangementFeePhp,
		proofSource,
		payments,
		extensionFeePhp: paymentStatus?.extensionFeePhp ?? null,
		proofSources: sessionProofs.length > 0 ? sessionProofs : proofSource ? [proofSource] : [],
	}
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function formatSettlementStatusLabel(
	status?: SessionChargesExportInput["settlementStatus"]
): string | null {
	if (!status || status === "not_applicable") return null
	if (status === "pending") return "Pending settlement"
	if (status === "settled") return "Settled"
	return null
}

function formatSettlementDateLabel(iso?: string | null): string | null {
	if (!iso) return null
	try {
		return new Date(iso).toLocaleDateString("en-PH", {
			year: "numeric",
			month: "short",
			day: "numeric",
		})
	} catch {
		return iso
	}
}

function formatPaymentOptionLabel(paymentOption?: string | null): string | null {
	const label = paymentOption?.trim()
	return label || null
}

function formatPhpPlain(amount: number): string {
	return amount.toFixed(0)
}

function buildFilenameStem(appointmentId: string): string {
	const date = new Date().toISOString().slice(0, 10)
	return `session-charges-${appointmentId.slice(0, 8)}-${date}`
}

function buildReceiptFilenameStem(appointmentId: string): string {
	const date = new Date().toISOString().slice(0, 10)
	return `payment-receipt-${appointmentId.slice(0, 8)}-${date}`
}

const RECEIPT_PAGE_WIDTH = 400
const RECEIPT_MARGIN = 28
const RECEIPT_LINE = 16
const RECEIPT_FONT_XS = 8
const RECEIPT_FONT_SM = 9
const RECEIPT_FONT_MD = 10
const RECEIPT_FONT_XL = 16
const RECEIPT_AMOUNT_SIZE = RECEIPT_FONT_SM

const RECEIPT_INK = rgb(0.12, 0.12, 0.14)
const RECEIPT_MUTED = rgb(0.42, 0.42, 0.48)
const RECEIPT_BORDER = rgb(0.82, 0.82, 0.86)
const RECEIPT_TOTAL_BG = rgb(0.94, 0.94, 0.97)

interface ReceiptLayout {
	pageWidth: number
	margin: number
	contentWidth: number
	amountRight: number
	metaValueX: number
	labelMaxWidth: number
}

function createReceiptLayout(pageWidth: number, margin: number, regular: PDFFont): ReceiptLayout {
	const contentWidth = pageWidth - margin * 2
	const amountRight = pageWidth - margin
	const amountColWidth = regular.widthOfTextAtSize("PHP 9,999,999.99", RECEIPT_AMOUNT_SIZE) + 4
	const labelMaxWidth = contentWidth - amountColWidth - 8
	const metaLabels = [
		"Receipt no.",
		"Date",
		"Session",
		"Reference",
		"Payment option",
		"Reference no.",
	]
	const metaLabelCol =
		Math.max(...metaLabels.map(label => regular.widthOfTextAtSize(label, RECEIPT_FONT_SM))) + 14

	return {
		pageWidth,
		margin,
		contentWidth,
		amountRight,
		metaValueX: margin + metaLabelCol,
		labelMaxWidth,
	}
}

function formatReceiptAmountValue(amount: number): string {
	return amount.toLocaleString("en-PH", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})
}

function formatReceiptDate(date: Date): string {
	return date.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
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

function drawReceiptDivider(
	page: PDFPage,
	y: number,
	width: number,
	margin: number,
	dashed = false
) {
	const x1 = margin
	const x2 = width - margin
	if (dashed) {
		for (let x = x1; x < x2; x += 6) {
			page.drawLine({
				start: { x, y },
				end: { x: Math.min(x + 3, x2), y },
				thickness: 0.5,
				color: RECEIPT_BORDER,
			})
		}
		return
	}
	page.drawLine({
		start: { x: x1, y },
		end: { x: x2, y },
		thickness: 0.75,
		color: RECEIPT_BORDER,
	})
}

function drawReceiptCentered(
	page: PDFPage,
	font: PDFFont,
	text: string,
	y: number,
	size: number,
	pageWidth: number,
	color = RECEIPT_INK
) {
	const textWidth = font.widthOfTextAtSize(text, size)
	page.drawText(text, {
		x: (pageWidth - textWidth) / 2,
		y,
		size,
		font,
		color,
	})
}

function drawReceiptMetaRow(
	page: PDFPage,
	font: PDFFont,
	label: string,
	value: string,
	y: number,
	layout: ReceiptLayout
) {
	page.drawText(label, {
		x: layout.margin,
		y,
		size: RECEIPT_FONT_SM,
		font,
		color: RECEIPT_MUTED,
	})
	const valueMaxWidth = layout.pageWidth - layout.margin - layout.metaValueX
	const displayValue = truncateToWidth(value, font, RECEIPT_FONT_SM, valueMaxWidth)
	page.drawText(displayValue, {
		x: layout.metaValueX,
		y,
		size: RECEIPT_FONT_SM,
		font,
		color: RECEIPT_INK,
	})
}

function drawReceiptAmountValue(
	page: PDFPage,
	font: PDFFont,
	amount: number | null,
	y: number,
	amountRight: number,
	placeholder = "—"
) {
	if (amount === null) {
		const textWidth = font.widthOfTextAtSize(placeholder, RECEIPT_AMOUNT_SIZE)
		page.drawText(placeholder, {
			x: amountRight - textWidth,
			y,
			size: RECEIPT_AMOUNT_SIZE,
			font,
			color: RECEIPT_INK,
		})
		return
	}

	const prefix = "PHP "
	const value = formatReceiptAmountValue(amount)
	const prefixWidth = font.widthOfTextAtSize(prefix, RECEIPT_AMOUNT_SIZE)
	const valueWidth = font.widthOfTextAtSize(value, RECEIPT_AMOUNT_SIZE)
	const valueX = amountRight - valueWidth

	page.drawText(prefix, {
		x: valueX - prefixWidth,
		y,
		size: RECEIPT_AMOUNT_SIZE,
		font,
		color: RECEIPT_INK,
	})
	page.drawText(value, {
		x: valueX,
		y,
		size: RECEIPT_AMOUNT_SIZE,
		font,
		color: RECEIPT_INK,
	})
}

function drawReceiptAmountRow(
	page: PDFPage,
	font: PDFFont,
	boldFont: PDFFont,
	label: string,
	amount: number | null,
	y: number,
	layout: ReceiptLayout,
	opts?: { boldLabel?: boolean; mutedLabel?: boolean; amountPlaceholder?: string }
) {
	const labelFont = opts?.boldLabel ? boldFont : font
	const labelSize = opts?.boldLabel ? RECEIPT_FONT_MD : RECEIPT_FONT_SM
	const labelColor = opts?.mutedLabel ? RECEIPT_MUTED : RECEIPT_INK
	const labelText = truncateToWidth(label, labelFont, labelSize, layout.labelMaxWidth)

	page.drawText(labelText, {
		x: layout.margin,
		y,
		size: labelSize,
		font: labelFont,
		color: labelColor,
	})

	drawReceiptAmountValue(page, font, amount, y, layout.amountRight, opts?.amountPlaceholder)
}

export async function buildSessionChargesReceiptPdf(
	input: SessionChargesExportInput,
	proof?: QuotePaymentProofFile | QuotePaymentProofFile[] | null
): Promise<Uint8Array> {
	const lineCount = input.lineItems.length
	const hasBreakdown = Boolean(input.breakdown)
	const paymentOptionLabel = formatPaymentOptionLabel(input.paymentOption)
	const settlementStatusLabel = formatSettlementStatusLabel(input.settlementStatus)
	const settlementDueLabel =
		input.settlementStatus === "pending" ? formatSettlementDateLabel(input.settlementDueAt) : null
	const settledOnLabel =
		input.settlementStatus === "settled" ? formatSettlementDateLabel(input.settledAt) : null
	const headerBlock = 118
	const metaBlock =
		58 +
		(input.appointmentTitle?.trim() ? RECEIPT_LINE : 0) +
		(paymentOptionLabel ? RECEIPT_LINE : 0) +
		(input.externalReferenceNo?.trim() ? RECEIPT_LINE : 0) +
		(settlementStatusLabel ? RECEIPT_LINE : 0) +
		(settlementDueLabel ? RECEIPT_LINE : 0) +
		(settledOnLabel ? RECEIPT_LINE : 0)
	const tableHeader = 36
	const itemsBlock = Math.max(lineCount, 1) * RECEIPT_LINE
	const arrangementFeePhp =
		typeof input.billingArrangementFeePhp === "number" && input.billingArrangementFeePhp > 0
			? input.billingArrangementFeePhp
			: null
	const extensionFeePhp = Math.max(0, Math.floor(input.extensionFeePhp ?? 0))
	const payments = input.payments ?? []
	const paymentsBlock = payments.length > 0 ? 28 + payments.length * RECEIPT_LINE : 0
	const breakdownBlock = hasBreakdown
		? 108 +
			(extensionFeePhp > 0 ? RECEIPT_LINE : 0) +
			(arrangementFeePhp !== null ? RECEIPT_LINE : 0)
		: 0
	const footerBlock = 56
	const pageHeight = Math.min(
		792,
		Math.max(
			520,
			headerBlock +
				metaBlock +
				tableHeader +
				itemsBlock +
				breakdownBlock +
				paymentsBlock +
				footerBlock +
				48
		)
	)

	const pdf = await PDFDocument.create()
	const page = pdf.addPage([RECEIPT_PAGE_WIDTH, pageHeight])
	const regular = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

	const margin = RECEIPT_MARGIN
	const layout = createReceiptLayout(RECEIPT_PAGE_WIDTH, margin, regular)
	const receiptNo = input.appointmentId.replace(/-/g, "").slice(0, 12).toUpperCase()
	const generatedAt = new Date()

	let y = pageHeight - margin

	drawReceiptCentered(page, bold, "QUANBY LEGAL", y - 18, RECEIPT_FONT_XL, RECEIPT_PAGE_WIDTH)
	drawReceiptCentered(
		page,
		regular,
		"Session Payment Receipt",
		y - 34,
		RECEIPT_FONT_MD,
		RECEIPT_PAGE_WIDTH,
		RECEIPT_MUTED
	)
	y -= headerBlock

	drawReceiptMetaRow(page, regular, "Receipt no.", receiptNo, y, layout)
	y -= RECEIPT_LINE
	drawReceiptMetaRow(page, regular, "Date", formatReceiptDate(generatedAt), y, layout)
	y -= RECEIPT_LINE
	if (input.appointmentTitle?.trim()) {
		drawReceiptMetaRow(page, regular, "Session", input.appointmentTitle.trim(), y, layout)
		y -= RECEIPT_LINE
	}
	drawReceiptMetaRow(page, regular, "Reference", input.appointmentId, y, layout)
	y -= RECEIPT_LINE
	if (paymentOptionLabel) {
		drawReceiptMetaRow(page, regular, "Payment option", paymentOptionLabel, y, layout)
		y -= RECEIPT_LINE
	}
	if (input.externalReferenceNo?.trim()) {
		drawReceiptMetaRow(page, regular, "Reference no.", input.externalReferenceNo.trim(), y, layout)
		y -= RECEIPT_LINE
	}
	if (settlementStatusLabel) {
		drawReceiptMetaRow(page, regular, "Settlement status", settlementStatusLabel, y, layout)
		y -= RECEIPT_LINE
	}
	if (settlementDueLabel) {
		drawReceiptMetaRow(page, regular, "Expected settlement", settlementDueLabel, y, layout)
		y -= RECEIPT_LINE
	}
	if (settledOnLabel) {
		drawReceiptMetaRow(page, regular, "Settled on", settledOnLabel, y, layout)
		y -= RECEIPT_LINE
	}
	y -= 6

	drawReceiptDivider(page, y, RECEIPT_PAGE_WIDTH, margin)
	y -= 16

	const descHeader = "Description"
	const amtHeader = "Amount"
	const amtHeaderWidth = bold.widthOfTextAtSize(amtHeader, RECEIPT_FONT_SM)
	page.drawText(descHeader, {
		x: layout.margin,
		y,
		size: RECEIPT_FONT_SM,
		font: bold,
		color: RECEIPT_MUTED,
	})
	page.drawText(amtHeader, {
		x: layout.amountRight - amtHeaderWidth,
		y,
		size: RECEIPT_FONT_SM,
		font: bold,
		color: RECEIPT_MUTED,
	})
	y -= RECEIPT_LINE
	drawReceiptDivider(page, y, RECEIPT_PAGE_WIDTH, margin, true)
	y -= 14

	if (lineCount === 0) {
		drawReceiptAmountRow(page, regular, bold, "No documents listed", null, y, layout, {
			mutedLabel: true,
			amountPlaceholder: "—",
		})
		y -= RECEIPT_LINE
	} else {
		for (const item of input.lineItems) {
			const fee =
				item.notarialFeePhp !== null && item.notarialFeePhp >= 0 ? item.notarialFeePhp : null
			drawReceiptAmountRow(page, regular, bold, item.name, fee, y, layout, {
				amountPlaceholder: "Pending",
			})
			y -= RECEIPT_LINE
		}
	}

	if (input.breakdown) {
		y -= 6
		drawReceiptDivider(page, y, RECEIPT_PAGE_WIDTH, margin)
		y -= 16
		drawReceiptCentered(
			page,
			bold,
			"Summary",
			y,
			RECEIPT_FONT_SM,
			RECEIPT_PAGE_WIDTH,
			RECEIPT_MUTED
		)
		y -= RECEIPT_LINE + 4

		const b = input.breakdown
		const summaryRows = breakdownExportRows(b, extensionFeePhp, input.isConsultation)
		for (const [label, amount] of summaryRows) {
			drawReceiptAmountRow(page, regular, bold, label, amount, y, layout, {
				mutedLabel: true,
			})
			y -= RECEIPT_LINE
		}
		if (arrangementFeePhp !== null) {
			drawReceiptAmountRow(page, regular, bold, "Billing arrangement", arrangementFeePhp, y, layout)
			y -= RECEIPT_LINE
		}

		y -= 10
		const totalRowHeight = 24
		const totalTextY = y
		page.drawRectangle({
			x: layout.margin - 2,
			y: totalTextY - 8,
			width: layout.contentWidth + 4,
			height: totalRowHeight,
			color: RECEIPT_TOTAL_BG,
			borderColor: RECEIPT_BORDER,
			borderWidth: 0.5,
		})
		drawReceiptAmountRow(page, regular, bold, "TOTAL DUE", b.totalPhp, totalTextY, layout, {
			boldLabel: true,
		})
		y = totalTextY - totalRowHeight - 8

		if (payments.length > 0) {
			y -= 8
			drawReceiptCentered(
				page,
				bold,
				"Payments",
				y,
				RECEIPT_FONT_SM,
				RECEIPT_PAGE_WIDTH,
				RECEIPT_MUTED
			)
			y -= RECEIPT_LINE + 4
			for (const payment of payments) {
				const when = formatSettlementDateLabel(payment.paidAt)
				const method = formatPaymentOptionLabel(payment.paymentOption) ?? "Payment"
				const detail = [method, payment.referenceNo?.trim(), when].filter(Boolean).join(" · ")
				drawReceiptAmountRow(page, regular, bold, detail, payment.amountPhp, y, layout, {
					mutedLabel: true,
				})
				y -= RECEIPT_LINE
			}
		}
	} else {
		const docTotal = input.lineItems.reduce(
			(sum, item) =>
				sum + (item.notarialFeePhp !== null && item.notarialFeePhp > 0 ? item.notarialFeePhp : 0),
			0
		)
		if (docTotal > 0) {
			y -= 6
			drawReceiptDivider(page, y, RECEIPT_PAGE_WIDTH, margin)
			y -= 16
			drawReceiptAmountRow(
				page,
				regular,
				bold,
				input.isConsultation ? "Subtotal (consultation)" : "Subtotal (notarial)",
				docTotal,
				y,
				layout,
				{
					boldLabel: true,
				}
			)
			y -= RECEIPT_LINE
		}
	}

	y -= 8
	drawReceiptDivider(page, y, RECEIPT_PAGE_WIDTH, margin)
	y -= 16

	const footerLines = [
		`Thank you for using ${brand.shortName}.`,
		"This receipt summarizes session charges for your",
		input.isConsultation
			? "consultation appointment. Keep for your records."
			: "notarization appointment. Keep for your records.",
	]
	for (const line of footerLines) {
		drawReceiptCentered(page, regular, line, y, RECEIPT_FONT_XS, RECEIPT_PAGE_WIDTH, RECEIPT_MUTED)
		y -= 11
	}

	page.drawRectangle({
		x: 12,
		y: 12,
		width: RECEIPT_PAGE_WIDTH - 24,
		height: pageHeight - 24,
		borderColor: RECEIPT_BORDER,
		borderWidth: 1,
	})

	const proofPages = proof ? (Array.isArray(proof) ? proof : [proof]) : []
	for (const pageProof of proofPages) {
		await appendProofOfPayment(pdf, pageProof, pageProof.referenceNo ?? input.externalReferenceNo, {
			regular,
			bold,
		})
	}

	return pdf.save()
}

const PROOF_PAGE_WIDTH = 595
const PROOF_PAGE_HEIGHT = 842
const PROOF_MARGIN = 36

async function appendProofOfPayment(
	pdf: PDFDocument,
	proof: QuotePaymentProofFile,
	referenceNo: string | null | undefined,
	fonts: { regular: PDFFont; bold: PDFFont }
) {
	const mime = proof.mimeType.toLowerCase()
	if (mime.includes("pdf")) {
		const source = await PDFDocument.load(proof.bytes, { ignoreEncryption: true })
		const pages = await pdf.copyPages(source, source.getPageIndices())
		for (const page of pages) pdf.addPage(page)
		return
	}

	const image = mime.includes("png")
		? await pdf.embedPng(proof.bytes)
		: mime.includes("jpeg") || mime.includes("jpg")
			? await pdf.embedJpg(proof.bytes)
			: await pdf.embedPng(await convertImageToPng(proof.bytes, mime))

	const page = pdf.addPage([PROOF_PAGE_WIDTH, PROOF_PAGE_HEIGHT])
	let y = PROOF_PAGE_HEIGHT - PROOF_MARGIN - RECEIPT_FONT_XL
	page.drawText("Proof of payment", {
		x: PROOF_MARGIN,
		y,
		size: RECEIPT_FONT_XL,
		font: fonts.bold,
		color: RECEIPT_INK,
	})
	if (referenceNo?.trim()) {
		y -= RECEIPT_LINE + 2
		page.drawText(`Reference no. ${referenceNo.trim()}`, {
			x: PROOF_MARGIN,
			y,
			size: RECEIPT_FONT_MD,
			font: fonts.regular,
			color: RECEIPT_MUTED,
		})
	}
	const maxWidth = PROOF_PAGE_WIDTH - PROOF_MARGIN * 2
	const maxHeight = y - PROOF_MARGIN - 12
	const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1)
	const width = image.width * scale
	const height = image.height * scale
	page.drawImage(image, {
		x: (PROOF_PAGE_WIDTH - width) / 2,
		y: y - 12 - height,
		width,
		height,
	})
}

/** pdf-lib only embeds PNG/JPEG; re-encode other images (e.g. WEBP) through a canvas. */
async function convertImageToPng(bytes: Uint8Array, mimeType: string): Promise<Uint8Array> {
	const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mimeType }))
	const canvas = document.createElement("canvas")
	canvas.width = bitmap.width
	canvas.height = bitmap.height
	const ctx = canvas.getContext("2d")
	if (!ctx) throw new Error("Canvas is not available")
	ctx.drawImage(bitmap, 0, 0)
	bitmap.close()
	const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"))
	if (!blob) throw new Error("Could not convert the proof image")
	return new Uint8Array(await blob.arrayBuffer())
}

export async function fetchQuotePaymentProof(
	appointmentId: string,
	intentId?: string
): Promise<QuotePaymentProofFile> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const query = intentId ? `?intentId=${encodeURIComponent(intentId)}` : ""
	const res = await fetch(
		`${base}/v1/files/quote-payment-proof/${encodeURIComponent(appointmentId)}/content${query}`,
		{ credentials: "include" }
	)
	if (!res.ok) throw new Error(`Could not load proof of payment (${res.status})`)
	return {
		bytes: new Uint8Array(await res.arrayBuffer()),
		mimeType: res.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream",
	}
}

export function buildSessionChargesCsv(input: SessionChargesExportInput): string {
	const generatedAt = new Date().toISOString()
	const rows: string[] = [
		"Session charges export",
		`Appointment ID,${escapeCsvField(input.appointmentId)}`,
	]

	if (input.appointmentTitle?.trim()) {
		rows.push(`Appointment title,${escapeCsvField(input.appointmentTitle.trim())}`)
	}
	const paymentOptionLabel = formatPaymentOptionLabel(input.paymentOption)
	if (paymentOptionLabel) {
		rows.push(`Payment option,${escapeCsvField(paymentOptionLabel)}`)
	}
	if (input.externalReferenceNo?.trim()) {
		rows.push(`Reference no.,${escapeCsvField(input.externalReferenceNo.trim())}`)
	}
	if (typeof input.billingArrangementFeePhp === "number" && input.billingArrangementFeePhp > 0) {
		rows.push(`Billing arrangement,${formatPhpPlain(input.billingArrangementFeePhp)}`)
	}
	const settlementStatusLabel = formatSettlementStatusLabel(input.settlementStatus)
	if (settlementStatusLabel) {
		rows.push(`Settlement status,${escapeCsvField(settlementStatusLabel)}`)
	}
	if (input.settlementStatus === "pending" && input.settlementDueAt) {
		rows.push(
			`Expected settlement,${escapeCsvField(formatSettlementDateLabel(input.settlementDueAt) ?? input.settlementDueAt)}`
		)
	}
	if (input.settlementStatus === "settled" && input.settledAt) {
		rows.push(
			`Settled on,${escapeCsvField(formatSettlementDateLabel(input.settledAt) ?? input.settledAt)}`
		)
	}
	rows.push(
		`Generated at,${escapeCsvField(generatedAt)}`,
		"",
		input.isConsultation ? "Document,Consultation fee (PHP)" : "Document,Notarial fee (PHP)"
	)

	for (const item of input.lineItems) {
		const fee =
			item.notarialFeePhp !== null && item.notarialFeePhp >= 0
				? formatPhpPlain(item.notarialFeePhp)
				: ""
		rows.push(`${escapeCsvField(item.name)},${fee}`)
	}

	if (input.breakdown) {
		const b = input.breakdown
		const summaryRows = breakdownExportRows(b, input.extensionFeePhp ?? 0, input.isConsultation)
		rows.push(
			"",
			"Fee breakdown",
			"Line,Amount (PHP)",
			...summaryRows.map(([label, amount]) => `${label},${formatPhpPlain(amount)}`)
		)
		rows.push(`Total,${formatPhpPlain(b.totalPhp)}`)
	}

	if (input.payments && input.payments.length > 0) {
		rows.push("", "Payments", "Amount (PHP),Method,Reference,Date")
		for (const payment of input.payments) {
			rows.push(
				[
					formatPhpPlain(payment.amountPhp),
					escapeCsvField(formatPaymentOptionLabel(payment.paymentOption) ?? ""),
					escapeCsvField(payment.referenceNo?.trim() ?? ""),
					escapeCsvField(formatSettlementDateLabel(payment.paidAt) ?? ""),
				].join(",")
			)
		}
	}

	return rows.join("\n")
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

export function downloadSessionChargesCsv(
	input: SessionChargesExportInput,
	paymentStatus?: MeetingPaymentStatus | null,
	options?: { allowZeroTotal?: boolean }
) {
	if (!canDownloadSessionChargesReceipt(paymentStatus, options)) {
		throw new Error("Receipt download requires a successful payment.")
	}
	const csv = buildSessionChargesCsv(input)
	const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
	triggerBrowserDownload(blob, `${buildFilenameStem(input.appointmentId)}.csv`)
}

/** Downloads the receipt PDF; `proofAttachFailed` is true when the proof couldn't be appended. */
export async function downloadSessionChargesPdf(
	input: SessionChargesExportInput,
	paymentStatus?: MeetingPaymentStatus | null,
	options?: { allowZeroTotal?: boolean }
): Promise<{ proofAttachFailed: boolean }> {
	if (!canDownloadSessionChargesReceipt(paymentStatus, options)) {
		throw new Error("Receipt download requires a successful payment.")
	}
	let bytes: Uint8Array | null = null
	let proofAttachFailed = false
	const sources: SessionChargeProofSource[] =
		input.proofSources && input.proofSources.length > 0
			? input.proofSources
			: input.proofSource
				? [{ appointmentId: input.proofSource.appointmentId }]
				: []
	if (sources.length > 0) {
		const proofs: QuotePaymentProofFile[] = []
		for (const source of sources) {
			try {
				const proof = await fetchQuotePaymentProof(source.appointmentId, source.intentId)
				proofs.push({ ...proof, referenceNo: source.referenceNo })
			} catch {
				proofAttachFailed = true
			}
		}
		if (proofs.length > 0) {
			bytes = await buildSessionChargesReceiptPdf(input, proofs)
		}
	}
	bytes ??= await buildSessionChargesReceiptPdf(input)
	triggerBrowserDownload(
		new Blob([bytes as BlobPart], { type: "application/pdf" }),
		`${buildReceiptFilenameStem(input.appointmentId)}.pdf`
	)
	return { proofAttachFailed }
}

export function meetingDocumentDisplayName(att: AppointmentAttachment, index: number): string {
	const named = att.documentName?.trim()
	if (named) return named
	if (att.mimeType.includes("pdf")) return `Document ${index + 1}.pdf`
	if (att.mimeType.startsWith("image/")) return `Image ${index + 1}`
	return `Attachment ${index + 1}`
}

export function lineItemsFromAttachments(
	items: AppointmentAttachment[],
	documentName: (att: AppointmentAttachment, index: number) => string = meetingDocumentDisplayName
): SessionChargesLineItem[] {
	return items.map((att, idx) => ({
		name: documentName(att, idx),
		notarialFeePhp:
			typeof att.feePhp === "number" && att.feePhp >= 0 ? Math.floor(att.feePhp) : null,
	}))
}
