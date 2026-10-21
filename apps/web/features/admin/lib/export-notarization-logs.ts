import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { NotarizationLogsResult } from "@repo/contracts"

import {
	actTypeLabel,
	bookPageLabel,
	completionLabel,
	formatManilaDateTime,
	scStatusLabel,
} from "@/features/admin/lib/notarization-log-labels"

function escapeCsvField(value: string): string {
	return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}

function filenameStem(result: NotarizationLogsResult): string {
	return result.from === result.to
		? `notarization-logs-${result.from}`
		: `notarization-logs-${result.from}_${result.to}`
}

export function downloadNotarizationLogsCsv(result: NotarizationLogsResult): void {
	const header = [
		"Executed at (Asia/Manila)",
		"Act number",
		"Entry number",
		"Title",
		"Type",
		"ENP",
		"ENP email",
		"Parties",
		"Book",
		"Page",
		"Fee PHP",
		"Completion",
		"Supreme Court status",
		"Appointment ID",
	]
	const lines = [
		header.join(","),
		...result.rows.map(row =>
			[
				formatManilaDateTime(row.executedAt),
				row.actNumber,
				row.entryNumber ?? "",
				row.title,
				actTypeLabel(row.actType),
				row.enpName,
				row.enpEmail,
				row.parties,
				row.bookNo ?? "",
				row.pageNo ?? "",
				row.feePhp == null ? "" : String(row.feePhp),
				completionLabel(row.completionStatus),
				scStatusLabel(row.scStatus),
				row.appointmentId ?? "",
			]
				.map(escapeCsvField)
				.join(",")
		),
	]
	const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" })
	downloadBlob(blob, `${filenameStem(result)}.csv`)
}

function pdfSafe(text: string): string {
	return text.replace(/[^\x20-\x7E]/g, "?")
}

function truncate(text: string, max: number): string {
	const safe = pdfSafe(text)
	return safe.length <= max ? safe : `${safe.slice(0, Math.max(1, max - 3))}...`
}

function pdfFee(value: number | null): string {
	if (value == null) return "-"
	return `PHP ${value.toLocaleString("en-US")}`
}

export async function downloadNotarizationLogsPdf(result: NotarizationLogsResult): Promise<void> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)
	const pageWidth = 842
	const pageHeight = 595
	const marginX = 36
	const marginTop = 36
	const marginBottom = 36
	const headerRowHeight = 18
	// Completion on the first line, Supreme Court sync status under it — same pair as the table.
	const dataRowHeight = 28
	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.4, 0.4, 0.46)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const columns = [
		{ label: "Time", x: marginX, width: 108 },
		{ label: "Document", x: marginX + 112, width: 170 },
		{ label: "Type", x: marginX + 286, width: 110 },
		{ label: "ENP", x: marginX + 400, width: 120 },
		{ label: "Status", x: marginX + 524, width: 90 },
		{ label: "Book / page", x: marginX + 618, width: 80 },
		{ label: "Fee", x: marginX + 702, width: 68 },
	]

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop

	function drawHeader() {
		page.drawText("Notarization logs", { x: marginX, y, size: 16, font: fontBold, color: ink })
		y -= 18
		const range = result.from === result.to ? result.from : `${result.from} to ${result.to}`
		page.drawText(
			pdfSafe(
				`${range} | Asia/Manila | ${result.summary.completed} completed | ${result.summary.incomplete} incomplete | ${result.summary.voided} void | ${pdfFee(result.summary.feePhp)}`
			),
			{ x: marginX, y, size: 9, font, color: muted }
		)
		y -= 22
		page.drawRectangle({
			x: marginX,
			y: y - 4,
			width: pageWidth - marginX * 2,
			height: 16,
			color: headerBg,
		})
		for (const column of columns) {
			page.drawText(column.label, { x: column.x, y, size: 8, font: fontBold, color: ink })
		}
		y -= headerRowHeight
	}

	drawHeader()

	for (const row of result.rows) {
		if (y < marginBottom + dataRowHeight) {
			page = doc.addPage([pageWidth, pageHeight])
			y = pageHeight - marginTop
			drawHeader()
		}
		const cells = [
			truncate(formatManilaDateTime(row.executedAt), 22),
			truncate(row.title, 32),
			truncate(actTypeLabel(row.actType), 20),
			truncate(row.enpName, 22),
			completionLabel(row.completionStatus),
			truncate(bookPageLabel(row.bookNo, row.pageNo), 14),
			pdfFee(row.feePhp),
		]
		cells.forEach((cell, index) => {
			page.drawText(cell, { x: columns[index]!.x, y, size: 8, font, color: ink })
		})
		page.drawText(scStatusLabel(row.scStatus), {
			x: columns[4]!.x,
			y: y - 10,
			size: 7,
			font,
			color: muted,
		})
		y -= dataRowHeight
	}

	if (result.rows.length === 0) {
		page.drawText("No notarizations in this range.", {
			x: marginX,
			y,
			size: 10,
			font,
			color: muted,
		})
	}

	const bytes = await doc.save()
	downloadBlob(
		new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
		`${filenameStem(result)}.pdf`
	)
}
