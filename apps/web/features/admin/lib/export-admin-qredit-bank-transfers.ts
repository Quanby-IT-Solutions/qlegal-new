import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { AdminExternalTokenPurchase } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

const EXPORT_EMPTY = "—"

export type AdminQreditBankTransfersExportMeta = {
	scopeLabel: string
}

type ExportRow = {
	enp: string
	email: string
	kind: string
	amount: string
	statement: string
	qredits: string
	reference: string
	submitted: string
	confirmedAt: string
	status: string
}

function formatDateTime(iso: string | null | undefined): string {
	if (!iso) return EXPORT_EMPTY
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	return d.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	})
}

function formatPhp(amount: number): string {
	return amount.toLocaleString("en-PH")
}

function kindLabel(kind: AdminExternalTokenPurchase["kind"]): string {
	if (kind === "postpaid_statement") return "Postpaid bill"
	if (kind === "qredit_purchase") return "Qredit purchase"
	return "Qredit purchase"
}

function statementLabel(row: AdminExternalTokenPurchase): string {
	if (row.kind !== "postpaid_statement") return EXPORT_EMPTY
	const total =
		row.statementAmountPhp !== null && row.statementAmountPhp !== undefined
			? formatPhp(row.statementAmountPhp)
			: EXPORT_EMPTY
	const paid =
		row.amountPaidPhp !== null && row.amountPaidPhp !== undefined
			? formatPhp(row.amountPaidPhp)
			: "0"
	return `${total} / ${paid} paid`
}

function toExportRows(items: AdminExternalTokenPurchase[]): ExportRow[] {
	return items.map(row => ({
		enp: row.enpName?.trim() || row.enpUserId,
		email: row.enpEmail?.trim() || EXPORT_EMPTY,
		kind: kindLabel(row.kind),
		amount: formatPhp(row.amountPhp),
		statement: statementLabel(row),
		qredits:
			row.kind === "postpaid_statement" ? EXPORT_EMPTY : formatPhp(row.tokensToCredit),
		reference: row.referenceNo?.trim() || EXPORT_EMPTY,
		submitted: formatDateTime(row.proofSubmittedAt),
		confirmedAt: formatDateTime(row.confirmedAt),
		status: row.proofStatus,
	}))
}

function filenameStem(): string {
	return `qredit-bank-transfers-${new Date().toISOString().slice(0, 10)}`
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

function truncate(text: string, max: number): string {
	if (text.length <= max) return text
	return `${text.slice(0, Math.max(1, max - 1))}…`
}

export async function downloadAdminQreditBankTransfersPdf(
	items: AdminExternalTokenPurchase[],
	meta: AdminQreditBankTransfersExportMeta
): Promise<void> {
	const rows = toExportRows(items)
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)

	const pageWidth = 842
	const pageHeight = 595
	const marginX = 24
	const marginTop = 36
	const marginBottom = 32
	const titleSize = 14
	const metaSize = 8
	const headerSize = 7.5
	const cellSize = 7
	const rowHeight = 16
	const headerHeight = 18

	const columns: { key: keyof ExportRow; label: string; width: number }[] = [
		{ key: "enp", label: "ENP", width: 100 },
		{ key: "email", label: "Email", width: 110 },
		{ key: "kind", label: "Kind", width: 70 },
		{ key: "amount", label: "Amount", width: 48 },
		{ key: "statement", label: "Statement / paid", width: 78 },
		{ key: "qredits", label: "Qredits", width: 42 },
		{ key: "reference", label: "Reference", width: 78 },
		{ key: "submitted", label: "Submitted", width: 78 },
		{ key: "confirmedAt", label: "Confirmed at", width: 78 },
		{ key: "status", label: "Status", width: 58 },
	]

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — Qredit bank transfers`, {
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
			`${rows.length} transfer${rows.length === 1 ? "" : "s"} · Generated ${new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" })}`,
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
			const maxChars = Math.max(4, Math.floor(col.width / 4.0))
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
