import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import {
	ENB_FACILITY_NAME,
	enpRemarksForNotarialBook,
	formatFeesCharged,
	formatPartyGovernmentIdEvidence,
	isNotarialNotaryRole,
	isNotarialWitnessRole,
	NOTARIAL_BOOK_ADDRESS_MISSING,
	notarialBookDocumentStatusLines,
	notarialBookLocationLines,
	resolvePartyGovernmentId,
	type RegistryAct,
} from "@repo/contracts"

import { joinEnpRemarks } from "./enp-remarks"
import { requestPurposes } from "./request-purposes"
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
	/** ENP Digital Signature image (PNG/JPEG data URL) printed in the certification box. */
	enpSignatureImageData?: string | null
	/** Used when the resolved signature is a typed name that cannot be embedded as an image. */
	enpSignatureTypedText?: string | null
	/**
	 * Platform/facility named in the header and certification. Defaults to the Quanby
	 * Legal book string so existing callers and tests stay on that wording.
	 */
	facilityName?: string
}

const PAGE_WIDTH = 841.89
const PAGE_HEIGHT = 595.28
const MARGIN = 24
const FONT_SIZE = 6
const HEADER_FONT_SIZE = 5.5
const LINE_GAP = 1.6
const CELL_PADDING = 2.5
const CERT_FONT_SIZE = 6.5
const CERT_LEADING = 8.5
const ENGLISH_CERT_BEFORE =
	"I certify that the instruments listed above were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization, and to the accuracy and chronology of the entries in this Electronic Notarial Book, using the facility "
const FILIPINO_CERT_BEFORE = "Sa aklat na ito, na isinagawa gamit ang pasilidad "

const COLUMNS: { title: string; weight: number }[] = [
	{ title: "ENTRY NO.", weight: 1 },
	{ title: "NOTARIAL ACT [or NOTARIAL REQUEST]", weight: 0.9 },
	{ title: "DATE & TIME OF NOTARIZATION", weight: 0.8 },
	{ title: "DOCUMENT TITLE OR DESCRIPTION", weight: 1.1 },
	{ title: "NAME & ADDRESS OF THE PRINCIPAL(S) AND COMPETENT EVIDENCE OF IDENTITY", weight: 1.2 },
	{ title: "SIGNATURE OF PRINCIPAL(S)", weight: 0.9 },
	{ title: "NAME & ADDRESS OF WITNESS(ES) AND COMPETENT EVIDENCE OF IDENTITY", weight: 1.1 },
	{ title: "SIGNATURE OF WITNESS(ES)", weight: 0.9 },
	{ title: "FEES CHARGED", weight: 0.55 },
	{ title: "LOCATION OF THE PARTIES AT THE TIME OF NOTARIZATION", weight: 1 },
	{ title: "MODE OF NOTARIZATION [IEN or REN]", weight: 0.6 },
	{ title: "ENP'S REMARKS [incl. reasons for not completing]", weight: 0.95 },
	{ title: "DOCUMENT REFERENCE NO. (ENF No.-ENP No.-Entry No. / NRID)", weight: 1.1 },
	{ title: "PURPOSE OF REQUEST", weight: 0.8 },
	{ title: "DOCUMENT INFORMATION SPECIFIED BY THE REQUESTING PARTY", weight: 1 },
	{ title: "STATUS OF NOTARIAL ACT OR NOTARIAL REQUEST", weight: 0.9 },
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

function wrapParagraph(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.split(/\s+/).filter(Boolean)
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

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const paragraphs = toWinAnsi(text).split("\n")
	const lines = paragraphs.flatMap(paragraph => wrapParagraph(paragraph, font, size, maxWidth))
	return lines.length > 0 ? lines : [""]
}

export type EnbCertificationSegment = {
	text: string
	underline: boolean
	x: number
	width: number
}

/**
 * Wraps ordinary words and keeps each underlined part, the facility name, on one line.
 * When the name does not fit in the space left on the current line, it moves intact
 * to the next line so the underline can span it without a break.
 */
export function layoutEnbCertification(
	parts: ReadonlyArray<{ text: string; underline?: boolean }>,
	font: PDFFont,
	size: number,
	maxWidth: number
): EnbCertificationSegment[][] {
	const lines: EnbCertificationSegment[][] = []
	let line: EnbCertificationSegment[] = []
	let x = 0

	const commit = () => {
		if (line.length > 0) lines.push(line)
		line = []
		x = 0
	}

	const place = (text: string, underline: boolean) => {
		const width = font.widthOfTextAtSize(text, size)
		line.push({ text, underline, x, width })
		x += width
	}

	for (const part of parts) {
		const text = toWinAnsi(part.text)
		if (!text) continue
		if (part.underline) {
			const width = font.widthOfTextAtSize(text, size)
			if (width > maxWidth) {
				throw new Error("Electronic Notarial Book facility name does not fit on one line")
			}
			if (x > 0 && x + width > maxWidth) commit()
			place(text, true)
			continue
		}
		for (const token of text.split(/(\s+)/)) {
			if (!token) continue
			const blank = token.trim().length === 0
			if (blank && x === 0) continue
			const width = font.widthOfTextAtSize(token, size)
			if (!blank && x > 0 && x + width > maxWidth) commit()
			if (blank && x === 0) continue
			place(token, false)
		}
	}
	commit()
	return lines
}

/** Wraps on spaces, but never breaks `phrase` across lines. */
function wrapKeepingPhrase(
	text: string,
	phrase: string,
	font: PDFFont,
	size: number,
	maxWidth: number
): string[] {
	const marker = "\u0000"
	const shielded = phrase ? text.replaceAll(phrase, phrase.replaceAll(" ", marker)) : text
	const words = shielded
		.split(/\s+/)
		.filter(Boolean)
		.map(word => word.replaceAll(marker, " "))
	const lines: string[] = []
	let line = ""
	for (const word of words) {
		const candidate = line ? `${line} ${word}` : word
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
			line = candidate
			continue
		}
		if (line) lines.push(line)
		line = word
	}
	if (line) lines.push(line)
	return lines.length > 0 ? lines : [""]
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

function partyRowsFor(act: RegistryAct, witness: boolean): RegistryAct["parties"] {
	return act.parties.filter(party => {
		if (!party.name.trim()) return false
		if (isNotarialNotaryRole(party.role)) return false
		return isNotarialWitnessRole(party.role) === witness
	})
}

function partyNamesFor(act: RegistryAct, witness: boolean): string[] {
	return partyRowsFor(act, witness).map(party => party.name.trim())
}

/** The party's own address. A missing address stays blank rather than using the notary's. */
function formatPartyAddress(party: RegistryAct["parties"][number]): string | null {
	const address = party.address
	if (!address) return null
	const line = [address.homeStreet, address.barangay, address.cityProvince]
		.map(part => part.trim())
		.filter(Boolean)
		.join(", ")
	return line || null
}

export function partiesWithEvidence(act: RegistryAct, witness: boolean): string {
	const parties = partyRowsFor(act, witness)
	if (parties.length === 0) return "-"
	const role = witness ? "witness" : "principal"
	return parties
		.map(party => {
			const name = party.name.trim()
			const idType = formatPartyGovernmentIdEvidence(
				resolvePartyGovernmentId(
					act.partyIdentityEvidence,
					name,
					role,
					parties.map(p => p.name.trim())
				)
			)
			// Same placeholders as the HTML register: principals say "Address not on file",
			// witnesses keep an em dash so the cell is never blank in one export and filled in another.
			const address = formatPartyAddress(party) ?? (witness ? "—" : NOTARIAL_BOOK_ADDRESS_MISSING)
			return `${name}, ${address} (${idType})`
		})
		.join("; ")
}

function signatures(act: RegistryAct, witness: boolean): string {
	const role = witness ? "witness" : "principal"
	const signed = (act.principalEnbSignatures ?? []).filter(
		s => (s.signerRole ?? "principal") === role
	)
	if (signed.length > 0) {
		return signed
			.map(s => `Signed electronically by ${s.signerName}, ${formatDateTime(s.signedAt)}`)
			.join("; ")
	}
	if (partyNamesFor(act, witness).length === 0) return "-"
	return act.completionStatus === "completed"
		? "[digital signature on the notarized electronic document]"
		: "[pending signature]"
}

/**
 * DOCUMENT TITLE OR DESCRIPTION column: document title, then Pre-signed or For Signature.
 * Pre-signed entries add the signing date and place captured at upload (BUG-024).
 */
export function documentDescription(
	act: Pick<RegistryAct, "title" | "signingMode"> & Partial<Pick<RegistryAct, "preSignedFacts">>
): string {
	const title = act.title.trim()
	const status = notarialBookDocumentStatusLines(act).join("; ")
	return title ? `${title}\n${status}` : status
}

/** The same resolver as the registry detail, the print view and the CSV (QUA-622). */
export function partiesLocation(act: RegistryAct): string {
	return notarialBookLocationLines({
		notarizationLocation: act.notarizationLocation,
		appointmentLocation: act.appointmentLocation,
		partySigningLocations: act.partySigningLocations,
	}).join("; ")
}

/** Mid-session placeholder. A cancelled session keeps the reason recorded on the appointment. */
const MID_SESSION_INCOMPLETE_REASON = "Awaiting end of notarization session"

function recordedBookReason(...parts: Array<string | null | undefined>): string {
	for (const part of parts) {
		const value = part?.trim() ?? ""
		if (!value || value === MID_SESSION_INCOMPLETE_REASON) continue
		return value
	}
	return ""
}

/** Status paired with ENP remarks — matches the HTML register. */
function notarialBookStatusLabel(act: RegistryAct): string {
	if (act.completionStatus === "void") return "void"
	if (act.completionStatus === "completed") return "notarized"
	if (act.appointmentStatus === "cancelled") return "cancelled"
	if (act.completionStatus === "incomplete") return "not completed"
	return "notarized"
}

function notCompletedReason(act: RegistryAct): string {
	const status = notarialBookStatusLabel(act)
	let note = "-"
	if (status === "void") {
		note = recordedBookReason(act.voidReason, act.voidRequestReason) || "Void"
		if (note !== "Void") note = `Void - ${note}`
	} else if (status === "cancelled") {
		note =
			recordedBookReason(
				act.appointmentCancelReason,
				act.incompleteReason,
				act.incompleteCircumstances
			) || "-"
	} else if (status === "not completed") {
		note =
			[recordedBookReason(act.incompleteReason), recordedBookReason(act.incompleteCircumstances)]
				.filter(Boolean)
				.join(" - ") || "Incomplete"
	}
	const joined = joinEnpRemarks(note, act.feePhp, act.feeRemarks)
	const explicit = act.feeRemarks?.trim() ?? ""
	const blankJoined = joined === "-" || joined.length === 0
	const remark = status === "notarized" && blankJoined && explicit ? explicit : joined
	return enpRemarksForNotarialBook({
		status,
		remark,
		empty: "-",
	})
}

function notarialActOrRequest(act: RegistryAct): string {
	const label = `Notarial Act: ${titleCase(mapRegistryActTypeToSc(act.actType))}`
	const requests = act.enbAccessRequests ?? []
	if (requests.length === 0) return label
	const kinds = Array.from(
		new Set(
			requests.map(req =>
				req.certifiedTrueCopy
					? "Reproduction (CTC)"
					: req.requestType === "copy"
						? "Reproduction"
						: "Inspection"
			)
		)
	)
	return `${label}; Notarial Request: ${kinds.join(", ")}`
}

/** Date-only label for the document-information column (matches the HTML register). */
function documentInfoDate(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Manila",
		day: "numeric",
		month: "short",
		year: "numeric",
	})
		.format(d)
		.replace(/,/g, "")
}

function electronicDocumentType(title: string): string {
	const cleaned = title
		.trim()
		.replace(/\.pdf$/i, "")
		.trim()
	return cleaned || "-"
}

function actDocumentInfo(act: RegistryAct): string {
	const parts = [documentInfoDate(act.executedAt), electronicDocumentType(act.title)]
	const principals = partyNamesFor(act, false)
	const witnesses = partyNamesFor(act, true)
	if (principals.length > 0) parts.push(`Principal: ${principals.join(", ")}`)
	if (witnesses.length > 0) parts.push(`Witness: ${witnesses.join(", ")}`)
	return parts.join("; ")
}

/**
 * Same content as the HTML register: the notarized document first, then any inspect/copy request.
 * Never leave this column blank when the HTML export has the act's document details.
 */
export function requestedDocumentInfo(act: RegistryAct): string {
	const blocks = [actDocumentInfo(act)]
	for (const req of act.enbAccessRequests ?? []) {
		const form = req.enbComplianceForm ?? req.ctcComplianceForm
		if (!form) {
			const title = req.registryActTitle?.trim()
			if (title) blocks.push(electronicDocumentType(title))
			continue
		}
		const witnesses = form.witnessNames?.trim() ? `; Witness: ${form.witnessNames.trim()}` : ""
		blocks.push(
			`${form.notarialActDate.trim() || "-"} ${form.documentType.trim() || "-"}; Principal: ${form.principalNames.trim() || "-"}${witnesses}`
		)
	}
	return blocks.join(" | ")
}

function actAndRequestStatus(act: RegistryAct): string {
	const label = notarialBookStatusLabel(act)
	const status =
		label === "void"
			? "Void"
			: label === "cancelled"
				? "Cancelled"
				: label === "not completed"
					? "Not completed"
					: "Notarized"
	const requests = (act.enbAccessRequests ?? []).map(req =>
		req.outcome === "granted"
			? "Request granted"
			: req.outcome === "refused"
				? `Request denied (${req.refusalReason?.trim() || "reason on file"})`
				: "Request pending"
	)
	return [status, ...requests].join("; ")
}

/** `scExternalRef` is stored as `NRID-…|NRN-…`; stub IDs are not real SC records. */
function nrid(act: RegistryAct): string {
	const id = act.scExternalRef?.split("|", 1)[0]?.trim() ?? ""
	if (!id.toUpperCase().startsWith("NRID-") || id.toUpperCase().startsWith("NRID-STUB-")) {
		return "Not yet synced"
	}
	return id
}

function rowCells(act: RegistryAct, header: EnbBookPdfHeader): string[] {
	const entryNo = act.entryNumber?.trim() || act.actNumber
	return [
		entryNo,
		notarialActOrRequest(act),
		formatDateTime(act.executedAt),
		documentDescription(act),
		partiesWithEvidence(act, false),
		signatures(act, false),
		partiesWithEvidence(act, true),
		signatures(act, true),
		formatFeesCharged({
			feePhp: act.feePhp,
			edstAmountPhp: act.edstAmountPhp,
			positiveFeeLabel: `PHP ${(act.feePhp ?? 0).toLocaleString("en-PH")}`,
		}),
		partiesLocation(act),
		resolveModeOfNotarization(act.sessionMode),
		notCompletedReason(act),
		`${[header.notaryFacilityNumber, header.notaryPublicNumber].filter(Boolean).join("-")}; Entry No.: ${entryNo}; NRID: ${nrid(act)}`,
		requestPurposes(act),
		requestedDocumentInfo(act),
		actAndRequestStatus(act),
	]
}

async function embedSignatureImage(doc: PDFDocument, dataUrl: string | null | undefined) {
	const match = dataUrl?.match(/^data:image\/(png|jpe?g);base64,(.+)$/)
	if (!match) return null
	try {
		const bytes = Buffer.from(match[2]!, "base64")
		return match[1] === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)
	} catch {
		return null
	}
}

/** Renders the monthly Electronic Notarial Book (Rule on Electronic Notarization columns) as a PDF. */
export async function buildEnbBookPdf(
	acts: RegistryAct[],
	header: EnbBookPdfHeader
): Promise<Buffer> {
	const facilityName = header.facilityName?.trim() || ENB_FACILITY_NAME
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const bold = await doc.embedFont(StandardFonts.HelveticaBold)
	const signatureItalic = await doc.embedFont(StandardFonts.TimesRomanItalic)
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
	let page!: PDFPage
	let y = 0

	const drawCellRow = (
		cells: string[][],
		rowHeight: number,
		f: PDFFont,
		size: number,
		shade: boolean
	) => {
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
		page.drawText(
			`ELECTRONIC NOTARIAL BOOK - Book ${header.bookNumber} (${monthName} ${header.year})`,
			{
				x: MARGIN,
				y: y - 21,
				size: 11,
				font: bold,
			}
		)
		const validUntil = header.commissionValidUntil
			? header.commissionValidUntil.toLocaleDateString("en-PH", {
					timeZone: "Asia/Manila",
					day: "2-digit",
					month: "long",
					year: "numeric",
				})
			: "-"
		const meta = toWinAnsi(
			[
				`ENP Name: ${header.enpName}`,
				`Roll Number: ${header.rollNumber}`,
				`ENP NPN: ${header.notaryPublicNumber}`,
				`Commission valid until: ${validUntil}`,
				`Facility: ${facilityName}`,
				`ENF Accreditation No.: ${header.notaryFacilityNumber}`,
			].join("   |   ")
		)
		const metaSize = 6.5
		const metaLines =
			font.widthOfTextAtSize(meta, metaSize) <= tableWidth
				? [meta]
				: wrapKeepingPhrase(meta, toWinAnsi(facilityName), font, metaSize, tableWidth)
		const metaLeading = 8
		metaLines.forEach((line, i) => {
			page.drawText(line, { x: MARGIN, y: y - 32 - i * metaLeading, size: metaSize, font })
		})
		y -= 40 + Math.max(0, metaLines.length - 1) * metaLeading
		drawCellRow(headerCells, headerRowHeight, bold, HEADER_FONT_SIZE, true)
	}

	startPage()

	if (pages.length === 1 && acts.length === 0) {
		const emptyNote = wrapText(
			"No notarial acts were recorded in this month.",
			font,
			FONT_SIZE,
			(widths[0] ?? 0) - CELL_PADDING * 2
		)
		drawCellRow(
			COLUMNS.map((_, i) => (i === 0 ? emptyNote : [""])),
			emptyNote.length * lineHeight + CELL_PADDING * 2,
			font,
			FONT_SIZE,
			false
		)
	}

	for (const act of acts) {
		const cells = rowCells(act, header).map((text, i) =>
			wrapText(text, font, FONT_SIZE, (widths[i] ?? 0) - CELL_PADDING * 2)
		)
		const rowHeight = Math.max(...cells.map(l => l.length)) * lineHeight + CELL_PADDING * 2
		if (y - rowHeight < MARGIN + 30) startPage()
		drawCellRow(cells, rowHeight, font, FONT_SIZE, false)
	}

	const certificationParagraphs = [
		[{ text: ENGLISH_CERT_BEFORE }, { text: facilityName, underline: true }],
		[{ text: FILIPINO_CERT_BEFORE }, { text: facilityName, underline: true }],
	]
	const certificationLines = certificationParagraphs.map(parts =>
		layoutEnbCertification(parts, font, CERT_FONT_SIZE, tableWidth)
	)
	const certHeight =
		certificationLines.reduce((sum, lines) => sum + 12 + lines.length * CERT_LEADING, 0) + 4
	const sigBoxWidth = 160
	const sigBoxHeight = 44
	if (y - certHeight - sigBoxHeight < MARGIN + 14) startPage()
	for (const lines of certificationLines) {
		lines.forEach((segments, i) => {
			const baseline = y - 12 - i * CERT_LEADING
			for (const segment of segments) {
				page.drawText(segment.text, {
					x: MARGIN + segment.x,
					y: baseline,
					size: CERT_FONT_SIZE,
					font,
					color: black,
				})
				if (!segment.underline) continue
				const underlineY = baseline - 1.15
				page.drawLine({
					start: { x: MARGIN + segment.x, y: underlineY },
					end: { x: MARGIN + segment.x + segment.width, y: underlineY },
					thickness: 0.8,
					color: black,
				})
			}
		})
		y -= 12 + lines.length * CERT_LEADING
	}
	y -= 4

	const sigX = PAGE_WIDTH - MARGIN - sigBoxWidth
	page.drawRectangle({
		x: sigX,
		y: y - sigBoxHeight,
		width: sigBoxWidth,
		height: sigBoxHeight,
		borderColor: black,
		borderWidth: 0.5,
	})
	const signature = await embedSignatureImage(doc, header.enpSignatureImageData)
	const typedSignature = toWinAnsi(header.enpSignatureTypedText?.trim() ?? "")
	if (signature) {
		const scale = Math.min(
			(sigBoxWidth - 8) / signature.width,
			(sigBoxHeight - 14) / signature.height,
			1
		)
		const w = signature.width * scale
		const h = signature.height * scale
		page.drawImage(signature, {
			x: sigX + (sigBoxWidth - w) / 2,
			y: y - 4 - h,
			width: w,
			height: h,
		})
	} else if (typedSignature) {
		let size = 13
		while (size > 7 && signatureItalic.widthOfTextAtSize(typedSignature, size) > sigBoxWidth - 10) {
			size -= 0.5
		}
		const textWidth = signatureItalic.widthOfTextAtSize(typedSignature, size)
		page.drawText(typedSignature, {
			x: sigX + (sigBoxWidth - textWidth) / 2,
			y: y - sigBoxHeight / 2 - size / 3,
			size,
			font: signatureItalic,
			color: rgb(0.07, 0.07, 0.07),
		})
	}
	const hasSignature = Boolean(signature || typedSignature)
	const sigCaption = toWinAnsi(
		hasSignature ? `ENP Digital Signature - ${header.enpName}` : "ENP Digital Signature"
	)
	page.drawText(sigCaption, {
		x: sigX + (sigBoxWidth - font.widthOfTextAtSize(sigCaption, 6)) / 2,
		y: y - sigBoxHeight + 4,
		size: 6,
		font,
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
