import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { PaymentIntent } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

const EXPORT_EMPTY = "—"

export type AdminPaymentsExportMeta = {
	scopeLabel: string
}

type ExportRow = {
	paidAt: string
	user: string
	email: string
	description: string
	purpose: string
	amount: string
	currency: string
	status: string
	settlement: string
	provider: string
	reference: string
}

function formatDateTime(iso: string | null | undefined): string {
	if (!iso) return EXPORT_EMPTY
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	const pad = (part: number) => String(part).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatPhp(amount: number): string {
	return amount.toLocaleString("en-PH")
}

function toExportRows(payments: PaymentIntent[]): ExportRow[] {
	return payments.map(p => ({
		paidAt: formatDateTime(p.paidAt),
		user: p.userName?.trim() || p.userId,
		email: p.userEmail?.trim() || EXPORT_EMPTY,
		description: p.description,
		purpose: p.purpose,
		amount: formatPhp(p.amount),
		currency: p.currency,
		status: p.status,
		settlement:
			p.settlementStatus && p.settlementStatus !== "not_applicable"
				? p.settlementStatus
				: EXPORT_EMPTY,
		provider: p.provider,
		reference: p.referenceNumber?.trim() || EXPORT_EMPTY,
	}))
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function toCsvRow(row: ExportRow): string {
	return [
		row.paidAt,
		row.user,
		row.email,
		row.description,
		row.purpose,
		row.amount,
		row.currency,
		row.status,
		row.settlement,
		row.provider,
		row.reference,
	]
		.map(escapeCsvField)
		.join(",")
}

function filenameStem(): string {
	return `payments-export-${new Date().toISOString().slice(0, 10)}`
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

export function downloadAdminPaymentsCsv(
	payments: PaymentIntent[],
	meta: AdminPaymentsExportMeta
): void {
	const rows = toExportRows(payments)
	const headers = [
		"Paid at",
		"User",
		"Email",
		"Description",
		"Purpose",
		"Amount",
		"Currency",
		"Status",
		"Settlement",
		"Provider",
		"Reference",
	]

	const lines = [
		`# ${brand.shortName} — Payments export`,
		`# Generated: ${new Date().toISOString()}`,
		`# Scope: ${meta.scopeLabel}`,
		`# Rows: ${rows.length}`,
		headers.join(","),
		...rows.map(toCsvRow),
	]

	const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
		type: "text/csv;charset=utf-8",
	})
	downloadBlob(blob, `${filenameStem()}.csv`)
}

function truncate(text: string, max: number): string {
	if (text.length <= max) return text
	return `${text.slice(0, Math.max(1, max - 1))}…`
}

export async function downloadAdminPaymentsPdf(
	payments: PaymentIntent[],
	meta: AdminPaymentsExportMeta
): Promise<void> {
	const rows = toExportRows(payments)
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)

	const pageWidth = 842
	const pageHeight = 595
	const marginX = 28
	const marginTop = 36
	const marginBottom = 32
	const titleSize = 14
	const metaSize = 8
	const headerSize = 8
	const cellSize = 7.5
	const rowHeight = 16
	const headerHeight = 18

	const columns: { key: keyof ExportRow; label: string; width: number }[] = [
		{ key: "paidAt", label: "Paid at", width: 78 },
		{ key: "user", label: "User", width: 90 },
		{ key: "email", label: "Email", width: 110 },
		{ key: "description", label: "Description", width: 120 },
		{ key: "amount", label: "Amount", width: 48 },
		{ key: "status", label: "Status", width: 58 },
		{ key: "settlement", label: "Settlement", width: 58 },
		{ key: "provider", label: "Provider", width: 48 },
		{ key: "reference", label: "Reference", width: 76 },
	]

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — Payments export`, {
			x: marginX,
			y,
			size: titleSize,
			font: fontBold,
			color: ink,
		})
		y -= 14
		page.drawText(meta.scopeLabel, {
			x: marginX,
			y,
			size: metaSize,
			font,
			color: muted,
		})
		y -= 12
		page.drawText(
			`${rows.length} payment${rows.length === 1 ? "" : "s"} · Generated ${new Date().toLocaleString("en-PH")}`,
			{
				x: marginX,
				y,
				size: metaSize,
				font,
				color: muted,
			}
		)
		y -= 16
	}

	const drawTableHeader = () => {
		page.drawRectangle({
			x: marginX,
			y: y - headerHeight + 4,
			width: pageWidth - marginX * 2,
			height: headerHeight,
			color: headerBg,
			borderColor: border,
			borderWidth: 0.5,
		})
		let x = marginX + 4
		for (const col of columns) {
			page.drawText(col.label, {
				x,
				y: y - 8,
				size: headerSize,
				font: fontBold,
				color: ink,
			})
			x += col.width
		}
		y -= headerHeight + 2
	}

	const drawFooter = () => {
		page.drawText(`Page ${pageIndex}`, {
			x: pageWidth - marginX - 48,
			y: 16,
			size: 8,
			font,
			color: muted,
		})
	}

	drawPageChrome()
	drawTableHeader()

	for (const row of rows) {
		if (y < marginBottom + rowHeight) {
			drawFooter()
			page = doc.addPage([pageWidth, pageHeight])
			pageIndex += 1
			y = pageHeight - marginTop
			drawPageChrome()
			drawTableHeader()
		}

		let x = marginX + 4
		for (const col of columns) {
			const raw = row[col.key]
			const maxChars = Math.max(4, Math.floor(col.width / 4.2))
			page.drawText(truncate(raw, maxChars), {
				x,
				y: y - 4,
				size: cellSize,
				font,
				color: ink,
			})
			x += col.width
		}
		page.drawLine({
			start: { x: marginX, y: y - rowHeight + 8 },
			end: { x: pageWidth - marginX, y: y - rowHeight + 8 },
			thickness: 0.4,
			color: border,
		})
		y -= rowHeight
	}

	drawFooter()

	const bytes = await doc.save()
	const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" })
	downloadBlob(blob, `${filenameStem()}.pdf`)
}
