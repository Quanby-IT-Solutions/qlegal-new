import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import PizZip from "pizzip"

import type { AdminMonthlyBookSubmission } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

import {
	enbOversightStatusLabel,
	formatEnbSubmittedOn,
	resolveEnbOversightStatus,
	resolveEnbScSync,
} from "./admin-enp-notarial-books-oversight"

const EXPORT_EMPTY = "—"

export type EnbOversightExportFormat = "csv" | "pdf" | "xlsx"

export type EnbOversightExportMeta = {
	scopeLabel: string
	bookYearKey: string
	includeEntryDetails: boolean
}

export type EnbOversightEntryDetail = {
	enpUserId: string
	enpName: string
	commissionNumber: string | null
	docNo: string
	date: string
	documentTitle: string
	principal: string
	actType: string
	fee: string
	status: string
}

type SummaryExportRow = {
	enp: string
	commission: string
	location: string
	entries: string
	status: string
	submittedOn: string
	scSync: string
	email: string
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
	return value
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

function filenameStem(bookYearKey: string): string {
	return `enp-notarial-books-${bookYearKey}-${new Date().toISOString().slice(0, 10)}`
}

function toSummaryRows(rows: AdminMonthlyBookSubmission[]): SummaryExportRow[] {
	return rows.map(row => ({
		enp: row.name,
		commission: row.commissionNumber?.trim() || EXPORT_EMPTY,
		location: row.location?.trim() || EXPORT_EMPTY,
		entries: String(row.entryCount),
		status: enbOversightStatusLabel(resolveEnbOversightStatus(row)),
		submittedOn: formatEnbSubmittedOn(row),
		scSync: resolveEnbScSync(row).label.replace(/[✓⚠]/g, "").trim(),
		email: row.email?.trim() || EXPORT_EMPTY,
	}))
}

function truncate(text: string, max: number): string {
	if (text.length <= max) return text
	return `${text.slice(0, Math.max(1, max - 1))}…`
}

function xmlEscape(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}

function buildCsv(
	summary: SummaryExportRow[],
	details: EnbOversightEntryDetail[],
	meta: EnbOversightExportMeta
): string {
	const lines = [
		`# ${brand.shortName} — ENP Notarial Books export`,
		`# Generated: ${new Date().toISOString()}`,
		`# Scope: ${meta.scopeLabel}`,
		`# Book: ${meta.bookYearKey}`,
		`# Rows: ${summary.length}`,
	]

	const summaryHeaders = [
		"ENP",
		"Commission",
		"Location",
		"Entries this month",
		"Status",
		"Submitted on",
		"SC sync",
		"Email",
	]
	lines.push("", "# Summary", summaryHeaders.join(","))
	for (const row of summary) {
		lines.push(
			[
				row.enp,
				row.commission,
				row.location,
				row.entries,
				row.status,
				row.submittedOn,
				row.scSync,
				row.email,
			]
				.map(escapeCsvField)
				.join(",")
		)
	}

	if (meta.includeEntryDetails && details.length > 0) {
		const detailHeaders = [
			"ENP",
			"Commission",
			"Doc No.",
			"Date",
			"Document",
			"Principal",
			"Act type",
			"Fee",
			"Status",
		]
		lines.push("", "# Entry details", detailHeaders.join(","))
		for (const row of details) {
			lines.push(
				[
					row.enpName,
					row.commissionNumber?.trim() || EXPORT_EMPTY,
					row.docNo,
					row.date,
					row.documentTitle,
					row.principal,
					row.actType,
					row.fee,
					row.status,
				]
					.map(escapeCsvField)
					.join(",")
			)
		}
	}

	return `\uFEFF${lines.join("\n")}`
}

async function buildPdf(
	summary: SummaryExportRow[],
	meta: EnbOversightExportMeta
): Promise<Uint8Array> {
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

	const columns: { key: keyof SummaryExportRow; label: string; width: number }[] = [
		{ key: "enp", label: "ENP", width: 130 },
		{ key: "commission", label: "Commission", width: 90 },
		{ key: "location", label: "Location", width: 110 },
		{ key: "entries", label: "Entries", width: 48 },
		{ key: "status", label: "Status", width: 110 },
		{ key: "submittedOn", label: "Submitted on", width: 80 },
		{ key: "scSync", label: "SC sync", width: 80 },
		{ key: "email", label: "Email", width: 110 },
	]

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — ENP Notarial Books`, {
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
			`${summary.length} ENP${summary.length === 1 ? "" : "s"} · ${meta.bookYearKey} · Generated ${new Date().toLocaleString("en-PH")}`,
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

	for (const row of summary) {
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
	return doc.save()
}

function sheetRowsXml(rows: string[][]): string {
	const body = rows
		.map(row => {
			const cells = row
				.map(value => `<c t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`)
				.join("")
			return `<row>${cells}</row>`
		})
		.join("")
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`
}

function buildXlsx(
	summary: SummaryExportRow[],
	details: EnbOversightEntryDetail[],
	meta: EnbOversightExportMeta
): Blob {
	const summaryTable: string[][] = [
		[
			"ENP",
			"Commission",
			"Location",
			"Entries this month",
			"Status",
			"Submitted on",
			"SC sync",
			"Email",
		],
		...summary.map(row => [
			row.enp,
			row.commission,
			row.location,
			row.entries,
			row.status,
			row.submittedOn,
			row.scSync,
			row.email,
		]),
	]

	const zip = new PizZip()
	zip.file(
		"[Content_Types].xml",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
${
	meta.includeEntryDetails && details.length > 0
		? `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
		: ""
}
</Types>`
	)
	zip.file(
		"_rels/.rels",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
	)

	const hasDetails = meta.includeEntryDetails && details.length > 0
	zip.file(
		"xl/workbook.xml",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>
<sheet name="Summary" sheetId="1" r:id="rId1"/>
${hasDetails ? `<sheet name="Entry details" sheetId="2" r:id="rId2"/>` : ""}
</sheets>
</workbook>`
	)
	zip.file(
		"xl/_rels/workbook.xml.rels",
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
${
	hasDetails
		? `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>`
		: ""
}
</Relationships>`
	)
	zip.file("xl/worksheets/sheet1.xml", sheetRowsXml(summaryTable))
	if (hasDetails) {
		const detailTable: string[][] = [
			[
				"ENP",
				"Commission",
				"Doc No.",
				"Date",
				"Document",
				"Principal",
				"Act type",
				"Fee",
				"Status",
			],
			...details.map(row => [
				row.enpName,
				row.commissionNumber?.trim() || EXPORT_EMPTY,
				row.docNo,
				row.date,
				row.documentTitle,
				row.principal,
				row.actType,
				row.fee,
				row.status,
			]),
		]
		zip.file("xl/worksheets/sheet2.xml", sheetRowsXml(detailTable))
	}

	const bytes = zip.generate({ type: "uint8array" })
	return new Blob([new Uint8Array(bytes)], {
		type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	})
}

export async function downloadAdminEnbOversightExport(
	rows: AdminMonthlyBookSubmission[],
	details: EnbOversightEntryDetail[],
	meta: EnbOversightExportMeta,
	format: EnbOversightExportFormat
): Promise<void> {
	const summary = toSummaryRows(rows)
	const stem = filenameStem(meta.bookYearKey)

	if (format === "csv") {
		const csv = buildCsv(summary, details, meta)
		downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${stem}.csv`)
		return
	}

	if (format === "pdf") {
		const bytes = await buildPdf(summary, meta)
		downloadBlob(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), `${stem}.pdf`)
		return
	}

	downloadBlob(buildXlsx(summary, details, meta), `${stem}.xlsx`)
}
