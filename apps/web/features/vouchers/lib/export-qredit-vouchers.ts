import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { QreditVoucher, QreditVoucherStatus } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

export const VOUCHER_STATUS_LABELS: Record<QreditVoucherStatus, string> = {
	active: "Valid",
	redeemed: "Redeemed",
	revoked: "Revoked",
}

type ExportRow = { code: string; status: string; redeemedBy: string }

function toExportRows(vouchers: QreditVoucher[]): ExportRow[] {
	return vouchers.map(v => ({
		code: v.code,
		status: VOUCHER_STATUS_LABELS[v.status],
		redeemedBy: v.redeemedBy?.email ?? "",
	}))
}

function escapeCsvField(value: string): string {
	return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function truncate(text: string, max: number): string {
	return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`
}

function filenameStem(): string {
	return `qredit-voucher-codes-${new Date().toISOString().slice(0, 10)}`
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

export function downloadQreditVouchersCsv(vouchers: QreditVoucher[]): void {
	const lines = [
		"Code,Status,Redeemed by",
		...toExportRows(vouchers).map(r =>
			[r.code, r.status, r.redeemedBy].map(escapeCsvField).join(",")
		),
	]
	const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" })
	downloadBlob(blob, `${filenameStem()}.csv`)
}

export async function downloadQreditVouchersPdf(vouchers: QreditVoucher[]): Promise<void> {
	const rows = toExportRows(vouchers)
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)
	const codeFont = await doc.embedFont(StandardFonts.CourierBold)

	const pageWidth = 595
	const pageHeight = 842
	const marginX = 48
	const marginTop = 56
	const marginBottom = 48
	const rowHeight = 22
	const headerHeight = 20
	const tableWidth = pageWidth - marginX * 2
	const columns = {
		index: marginX + 8,
		code: marginX + 44,
		status: marginX + 150,
		redeemedBy: marginX + 230,
	}

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)
	const valid = rgb(0.02, 0.47, 0.34)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — Qredit voucher codes`, {
			x: marginX,
			y,
			size: 14,
			font: fontBold,
			color: ink,
		})
		y -= 16
		page.drawText(
			`${rows.length} code${rows.length === 1 ? "" : "s"} · Generated ${new Date().toLocaleString("en-PH")}`,
			{ x: marginX, y, size: 8, font, color: muted }
		)
		y -= 20
	}

	const drawTableHeader = () => {
		page.drawRectangle({
			x: marginX,
			y: y - headerHeight + 6,
			width: tableWidth,
			height: headerHeight,
			color: headerBg,
			borderColor: border,
			borderWidth: 0.5,
		})
		for (const [label, x] of [
			["#", columns.index],
			["Code", columns.code],
			["Status", columns.status],
			["Redeemed by", columns.redeemedBy],
		] as const) {
			page.drawText(label, { x, y: y - 8, size: 9, font: fontBold, color: ink })
		}
		y -= headerHeight + 4
	}

	const drawFooter = () => {
		page.drawText(`Page ${pageIndex}`, {
			x: pageWidth - marginX - 40,
			y: 24,
			size: 8,
			font,
			color: muted,
		})
	}

	drawPageChrome()
	drawTableHeader()

	rows.forEach((row, i) => {
		if (y < marginBottom + rowHeight) {
			drawFooter()
			page = doc.addPage([pageWidth, pageHeight])
			pageIndex += 1
			y = pageHeight - marginTop
			drawPageChrome()
			drawTableHeader()
		}
		page.drawText(String(i + 1), { x: columns.index, y: y - 6, size: 9, font, color: muted })
		page.drawText(row.code, { x: columns.code, y: y - 7, size: 13, font: codeFont, color: ink })
		page.drawText(row.status, {
			x: columns.status,
			y: y - 6,
			size: 9,
			font: fontBold,
			color: row.status === VOUCHER_STATUS_LABELS.active ? valid : muted,
		})
		page.drawText(truncate(row.redeemedBy || "—", 52), {
			x: columns.redeemedBy,
			y: y - 6,
			size: 9,
			font,
			color: row.redeemedBy ? ink : muted,
		})
		page.drawLine({
			start: { x: marginX, y: y - rowHeight + 10 },
			end: { x: marginX + tableWidth, y: y - rowHeight + 10 },
			thickness: 0.4,
			color: border,
		})
		y -= rowHeight
	})

	drawFooter()

	const bytes = await doc.save()
	downloadBlob(
		new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
		`${filenameStem()}.pdf`
	)
}
