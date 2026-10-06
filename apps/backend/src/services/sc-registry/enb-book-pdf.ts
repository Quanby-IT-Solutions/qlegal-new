import type { RegistryAct } from "@repo/contracts"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"

import { mapRegistryActTypeToSc, resolveModeOfNotarization } from "./supreme-court-client"

export type EnbBookPdfHeader = {
	enpName: string
	rollNumber: string
	notaryPublicNumber: string
	commissionValidUntil: Date | null
	notaryFacilityNumber: string
	bookNumber: number
	year: number
	month: number
}

const PAGE_WIDTH = 841.89
const PAGE_HEIGHT = 595.28
const MARGIN = 24
const FONT_SIZE = 6
const HEADER_FONT_SIZE = 5.5
const LINE_GAP = 1.6
const CELL_PADDING = 2.5
const FACILITY_NAME = "Quanby Legal - Electronic Notary Services"

const COLUMNS: { title: string; weight: number }[] = [
	{ title: "ENTRY NO. (Doc-Page-Month-Year)", weight: 1.1 },
	{ title: "ELECTRONIC NOTARIAL ACT EXECUTED", weight: 0.9 },
	{ title: "DATE AND TIME OF ELECTRONIC NOTARIAL ACT", weight: 0.9 },
	{ title: "TITLE OR DESCRIPTION OF NOTARIZED ELECTRONIC DOCUMENT", weight: 1.2 },
	{ title: "NAME OF EACH PRINCIPAL", weight: 1.1 },
	{ title: "NAME OF EACH WITNESS (IF ANY)", weight: 1 },
	{ title: "COMPETENT EVIDENCE OF IDENTITY", weight: 1.1 },
	{ title: "FEE CHARGED", weight: 0.6 },
	{ title: "PARTIES WITHIN THE PHILIPPINES / LIMITED EXTRATERRITORIAL VENUE", weight: 0.8 },
	{ title: "MODE OF NOTARIZATION (IEN/REN)", weight: 0.9 },
	{ title: "REASONS FOR NOT COMPLETING THE ACT", weight: 1 },
	{ title: "INSPECT / COPY / CTC REQUESTS", weight: 1.1 },
	{ title: "SC NOTARIAL REGISTRY ID (NRID)", weight: 1.1 },
]

/** Standard PDF fonts only encode WinAnsi; replace anything else so drawText never throws. */
function toWinAnsi(value: string): string {
	return value
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[\u201C\u201D]/g, '"')
		.replace(/[\u2013\u2014]/g, "-")
		.replace(/\u2026/g, "...")
		.replace(/[\r\n\t]+/g, " ")
		.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = toWinAnsi(text).split(/\s+/).filter(Boolean)
	if (words.length === 0) return [""]
	const lines: string[] = []
	let line = ""
	for (const word of words) {
		const candidate = line ? `${line} ${word}` : word
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
			line = candidate
			continue
		}
		if (line) lines.push(line)
		let rest = word
		while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
			let cut = rest.length - 1
			while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--
			lines.push(rest.slice(0, cut))
			rest = rest.slice(cut)
		}
		line = rest
	}
	if (line) lines.push(line)
	return lines
}

function formatDateTime(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		day: "2-digit",
		month: "long",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	})
}

function titleCase(value: string): string {
	return value.replace(/\b\w/g, c => c.toUpperCase())
}

function partyNames(act: RegistryAct, witness: boolean): string {
	const names = act.parties
		.filter(p => /witness/i.test(p.role) === witness)
		.map(p => p.name.trim())
		.filter(Boolean)
	return names.length > 0 ? names.join("; ") : "-"
}

function identityEvidence(act: RegistryAct): string {
	const evidence = act.partyIdentityEvidence ?? []
	if (evidence.length === 0) return "-"
	return evidence.map(row => `${row.name}: ${row.governmentIdType}`).join("; ")
}

function withinPhilippines(act: RegistryAct): string {
	const location = act.notarizationLocation?.trim() ?? ""
	return /embassy|consular|honorary consul|extraterritorial/i.test(location) ? "No" : "Yes"
}

function notCompletedReason(act: RegistryAct): string {
	if (act.completionStatus === "void") {
		return `Void${act.voidReason?.trim() ? ` - ${act.voidReason.trim()}` : ""}`
	}
	if (act.completionStatus === "incomplete") {
		return (
			[act.incompleteReason?.trim(), act.incompleteCircumstances?.trim()].filter(Boolean).join(" - ") ||
			"Incomplete"
		)
	}
	return "-"
}

function accessRequests(act: RegistryAct): string {
	const requests = act.enbAccessRequests ?? []
	if (requests.length === 0) return "-"
	return requests
		.map(req => {
			const kind = req.certifiedTrueCopy
				? "CTC"
				: req.requestType === "copy"
					? "Copy"
					: "Inspect"
			const outcome =
				req.outcome === "granted"
					? "Granted"
					: req.outcome === "refused"
						? `Refused - ${req.refusalReason?.trim() || "reason on file"}`
						: "Pending"
			return `${kind}: ${req.requesterName}; purpose: ${req.lawfulPurpose}; ${outcome}`
		})
		.join(" | ")
}

/** `scExternalRef` is stored as `NRID-…|NRN-…`; stub IDs are not real SC records. */
function nrid(act: RegistryAct): string {
	const id = act.scExternalRef?.split("|", 1)[0]?.trim() ?? ""
	if (!id.toUpperCase().startsWith("NRID-") || id.toUpperCase().startsWith("NRID-STUB-")) {
		return "Not yet synced"
	}
	return id
}

function rowCells(act: RegistryAct): string[] {
	return [
		act.entryNumber?.trim() || act.actNumber,
		titleCase(mapRegistryActTypeToSc(act.actType)),
		formatDateTime(act.executedAt),
		act.title.trim() || "-",
		partyNames(act, false),
		partyNames(act, true),
		identityEvidence(act),
		`PHP ${(act.feePhp ?? 0).toLocaleString("en-PH")}`,
		withinPhilippines(act),
		resolveModeOfNotarization(act.sessionMode),
		notCompletedReason(act),
		accessRequests(act),
		nrid(act),
	]
}

/** Renders the monthly Electronic Notarial Book (Rule on Electronic Notarization columns) as a PDF. */
export async function buildEnbBookPdf(acts: RegistryAct[], header: EnbBookPdfHeader): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const bold = await doc.embedFont(StandardFonts.HelveticaBold)
	const monthName = new Date(header.year, header.month - 1, 1).toLocaleString("en-US", {
		month: "long",
	})
	doc.setTitle(`Electronic Notarial Book ${header.bookNumber} - ${monthName} ${header.year}`)
	doc.setAuthor(toWinAnsi(header.enpName))
	doc.setProducer("Quanby Legal")

	const tableWidth = PAGE_WIDTH - MARGIN * 2
	const totalWeight = COLUMNS.reduce((sum, c) => sum + c.weight, 0)
	const widths = COLUMNS.map(c => (c.weight / totalWeight) * tableWidth)
	const lineHeight = FONT_SIZE + LINE_GAP
	const black = rgb(0, 0, 0)

	const pages: PDFPage[] = []
	let page: PDFPage
	let y = 0

	const drawCellRow = (cells: string[][], rowHeight: number, f: PDFFont, size: number, shade: boolean) => {
		let x = MARGIN
		cells.forEach((lines, i) => {
			const w = widths[i] ?? 0
			page.drawRectangle({
				x,
				y: y - rowHeight,
				width: w,
				height: rowHeight,
				borderColor: black,
				borderWidth: 0.5,
				color: shade ? rgb(0.95, 0.95, 0.95) : undefined,
			})
			lines.forEach((line, li) => {
				page.drawText(line, {
					x: x + CELL_PADDING,
					y: y - CELL_PADDING - size - li * (size + LINE_GAP),
					size,
					font: f,
					color: black,
				})
			})
			x += w
		})
		y -= rowHeight
	}

	const headerCells = COLUMNS.map((c, i) =>
		wrapText(c.title, bold, HEADER_FONT_SIZE, (widths[i] ?? 0) - CELL_PADDING * 2)
	)
	const headerRowHeight =
		Math.max(...headerCells.map(l => l.length)) * (HEADER_FONT_SIZE + LINE_GAP) + CELL_PADDING * 2

	const startPage = () => {
		page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
		pages.push(page)
		y = PAGE_HEIGHT - MARGIN

		page.drawText("Supreme Court of the Philippines - Electronic Notary Services", {
			x: MARGIN,
			y: y - 8,
			size: 8,
			font,
		})
		page.drawText(`ELECTRONIC NOTARIAL BOOK - Book ${header.bookNumber} (${monthName} ${header.year})`, {
			x: MARGIN,
			y: y - 21,
			size: 11,
			font: bold,
		})
		const validUntil = header.commissionValidUntil
			? header.commissionValidUntil.toLocaleDateString("en-PH", {
					timeZone: "Asia/Manila",
					day: "2-digit",
					month: "long",
					year: "numeric",
				})
			: "-"
		const meta = [
			`ENP Name: ${header.enpName}`,
			`Roll Number: ${header.rollNumber}`,
			`ENP NPN: ${header.notaryPublicNumber}`,
			`Commission valid until: ${validUntil}`,
			`Facility: ${FACILITY_NAME} (${header.notaryFacilityNumber})`,
		].join("   |   ")
		page.drawText(toWinAnsi(meta), { x: MARGIN, y: y - 32, size: 6.5, font })
		y -= 40
		drawCellRow(headerCells, headerRowHeight, bold, HEADER_FONT_SIZE, true)
	}

	startPage()

	if (pages.length === 1 && acts.length === 0) {
		drawCellRow(
			COLUMNS.map(() => [""]),
			lineHeight + CELL_PADDING * 2,
			font,
			FONT_SIZE,
			false
		)
	}

	for (const act of acts) {
		const cells = rowCells(act).map((text, i) =>
			wrapText(text, font, FONT_SIZE, (widths[i] ?? 0) - CELL_PADDING * 2)
		)
		const rowHeight = Math.max(...cells.map(l => l.length)) * lineHeight + CELL_PADDING * 2
		if (y - rowHeight < MARGIN + 30) startPage()
		drawCellRow(cells, rowHeight, font, FONT_SIZE, false)
	}

	const certification = toWinAnsi(
		`I certify that the instruments listed above were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization, and to the accuracy and chronology of the entries in this Electronic Notarial Book, using the facility ${FACILITY_NAME}.`
	)
	const certLines = wrapText(certification, font, 6.5, tableWidth)
	if (y - certLines.length * 8.5 - 10 < MARGIN + 14) startPage()
	certLines.forEach((line, i) => {
		page.drawText(line, { x: MARGIN, y: y - 12 - i * 8.5, size: 6.5, font })
	})

	pages.forEach((p, i) => {
		const footer = `Page ${i + 1} of ${pages.length}   |   Month ${String(header.month).padStart(2, "0")}   |   Year ${header.year}   |   ${acts.length} ${acts.length === 1 ? "entry" : "entries"}`
		p.drawText(footer, {
			x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(footer, 6.5),
			y: MARGIN - 10,
			size: 6.5,
			font,
		})
	})

	return Buffer.from(await doc.save())
}
