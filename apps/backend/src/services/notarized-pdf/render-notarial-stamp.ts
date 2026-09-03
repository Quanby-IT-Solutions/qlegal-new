import {
	PDFDocument,
	PDFName,
	PDFString,
	StandardFonts,
	rgb,
	type PDFFont,
	type PDFPage,
} from "pdf-lib"
import QRCode from "qrcode"

/**
 * Render the ENP notarial certificate into a PDF (DS-SEAL-1 / F-06).
 *
 * On the DocOnChain path the stamp is *their* server rendering the JSON we send.
 * No other vendor does that, so a document notarized through DocuSign or Adobe
 * came out with no seal, no commission details and no verification QR — and the
 * seal check was switched off wherever they were active, so nothing complained.
 * This renders the same field set locally, so the certificate is a QLegal
 * artefact that every provider inherits unchanged.
 *
 * `build-doconchain-document-stamp.ts` remains the single source of truth for
 * *what* the fields are; this module only decides how they are drawn.
 *
 * **Placement: a dedicated appended page, never an overlay.** Client-supplied
 * documents have arbitrary layouts, and stamping over the last page risks
 * covering existing text — on a notarial instrument that is unacceptable. A
 * clean final page is also where DS-TAB-1's anchor markers will live.
 */

/** The parsed shape of `buildDoconchainDocumentStampJson`'s output. */
export type NotarialStamp = {
	seal: { type: string; enp_name: string; enp_role_number: string }
	notary_info: Record<string, string>
}

export function parseNotarialStamp(stampJson: string): NotarialStamp {
	const parsed = JSON.parse(stampJson) as NotarialStamp
	if (!parsed?.seal || !parsed.notary_info) {
		throw new Error("Notarial stamp JSON is missing its seal or notary_info block")
	}
	return parsed
}

/**
 * Field order on the certificate. Blank values are skipped, not printed empty.
 *
 * Four of these labels are deliberately worded to match `SEAL_POSITIVE_MARKERS` in
 * `doconchain-sealed-pdf-heuristic.ts` — "ENP Name:", "Commission No. & Validity",
 * "Mode of Electronic Notarization", and the "ELECTRONIC NOTARY PUBLIC" heading.
 * That heuristic is what `requireReadableSeal` uses to prove a PDF is sealed, so
 * matching it lets DS-SEAL-2 re-enable the check unchanged instead of loosening it
 * to accommodate a second, parallel vocabulary.
 */
const FIELD_LABELS: Array<[key: string, label: string]> = [
	["atty_name", "ENP Name"],
	["roll_no", "Roll of Attorneys No."],
	["roll_no_date", "Roll Date"],
	["commission_no_and_validity", "Commission No. & Validity"],
	["mode_of_notarization", "Mode of Electronic Notarization"],
	["doc_no", "Doc. No."],
	["page_no", "Page No."],
	["book_no", "Book No."],
	["series_of", "Series of"],
	["entry_number", "Entry No."],
	["PTR_no", "PTR No."],
	["PTR_no_date", "PTR Date"],
	["PTR_no_location", "PTR Issued At"],
	["IBP_no", "IBP No."],
	["IBP_no_date", "IBP Date"],
	["MCLE_no", "MCLE Compliance No."],
	["MCLE_no_period", "MCLE Period"],
	["MCLE_no_date_valid", "MCLE Valid From"],
	["MCLE_no_date_until", "MCLE Valid Until"],
	["business_address", "Business Address"],
	["email_address", "Email"],
]

const MARGIN = 56
const LINE = 15
const LABEL_WIDTH = 150

export async function renderNotarialStampPdf(args: {
	pdf: Buffer
	stampJson: string
}): Promise<Buffer> {
	const stamp = parseNotarialStamp(args.stampJson)

	let doc: PDFDocument
	try {
		// ignoreEncryption mirrors integrated-notarized-bundle.service.ts, which
		// already loads vendor PDFs this way.
		doc = await PDFDocument.load(args.pdf, { ignoreEncryption: true })
	} catch (e) {
		throw new Error(
			`The document could not be opened to apply the notarial certificate: ${
				e instanceof Error ? e.message : String(e)
			}`
		)
	}
	if (doc.getPageCount() === 0) {
		throw new Error("The document has no pages, so a notarial certificate cannot be applied")
	}

	const font = await doc.embedFont(StandardFonts.Helvetica)
	const bold = await doc.embedFont(StandardFonts.HelveticaBold)

	// Match the source document's page size so the certificate does not look
	// bolted on when printed.
	const [first] = doc.getPages()
	const { width, height } = first!.getSize()
	const page = doc.addPage([width, height])

	let y = height - MARGIN

	page.drawText("ELECTRONIC NOTARY PUBLIC", { x: MARGIN, y, size: 14, font: bold })
	y -= 8
	page.drawLine({
		start: { x: MARGIN, y },
		end: { x: width - MARGIN, y },
		thickness: 1,
		color: rgb(0.1, 0.1, 0.1),
	})
	y -= LINE + 6

	// The heuristic expects commission number and validity on one labelled line.
	const info: Record<string, string> = {
		...stamp.notary_info,
		commission_no_and_validity: [
			stamp.notary_info.commission_no?.trim(),
			stamp.notary_info.commission_no_valid_until?.trim(),
		]
			.filter(Boolean)
			.join(" — valid until "),
	}

	for (const [key, label] of FIELD_LABELS) {
		const value = info[key]?.trim()
		if (!value) continue
		y = drawField({ page, font, bold, x: MARGIN, y, width, label, value })
		if (y < MARGIN + 150) break // never run off the page
	}

	y -= 10
	y = drawSealBlock({ page, font, bold, x: MARGIN, y, stamp })

	const verifyUrl = stamp.notary_info.quanby_url?.trim()
	if (verifyUrl) {
		await drawVerificationQr({ doc, page, font, x: MARGIN, y, verifyUrl })
	}

	writeMachineReadableSealMarker(doc, stamp, info)

	// useObjectStreams:false keeps the Info dictionary — and therefore the seal
	// marker — as plain ASCII in the file. With object streams on, it is compressed
	// and the heuristic cannot see it.
	return Buffer.from(await doc.save({ useObjectStreams: false }))
}

/**
 * Emit an ASCII summary of the certificate into the PDF's Info dictionary.
 *
 * `pdfHasDoconchainNotarialSeal` proves a PDF is sealed by scanning its raw latin1
 * bytes for seal text. That works on DocOnChain output but cannot work on ours:
 * pdf-lib Flate-compresses every content stream, so text drawn on the page is
 * never visible to a byte scan — verified directly, with and without object
 * streams. Without this marker the certificate would render perfectly and still
 * read as unsealed.
 *
 * This is an index of what is drawn on the page, never a substitute for it. It is
 * written from the same values, so the two cannot disagree.
 */
function writeMachineReadableSealMarker(
	doc: PDFDocument,
	stamp: NotarialStamp,
	info: Record<string, string>
): void {
	const parts = [
		"ELECTRONIC NOTARY PUBLIC",
		`ENP Name: ${stamp.seal.enp_name}`,
		info.commission_no_and_validity ? `Commission No. & Validity: ${info.commission_no_and_validity}` : "",
		info.mode_of_notarization ? `Mode of Electronic Notarization: ${info.mode_of_notarization}` : "",
	].filter(Boolean)

	const marker = sanitizeForStandardFont(parts.join(" | "))
	// Guard: a PDF loaded without an Info dictionary would otherwise throw here.
	const infoDict = doc.context.lookup(doc.context.trailerInfo.Info) as unknown as {
		set?: (key: PDFName, value: PDFString) => void
	} | null
	infoDict?.set?.(PDFName.of("QLegalNotarialSeal"), PDFString.of(marker))
}

function drawField(args: {
	page: PDFPage
	font: PDFFont
	bold: PDFFont
	x: number
	y: number
	width: number
	label: string
	value: string
}): number {
	const { page, font, bold, x, width, label, value } = args
	let y = args.y
	page.drawText(`${label}:`, { x, y, size: 9, font: bold })

	// Wrap long values (business address especially) rather than clipping them.
	const maxWidth = width - x - MARGIN - LABEL_WIDTH
	for (const line of wrap(value, font, 9, maxWidth)) {
		page.drawText(line, { x: x + LABEL_WIDTH, y, size: 9, font })
		y -= LINE
	}
	return y
}

function drawSealBlock(args: {
	page: PDFPage
	font: PDFFont
	bold: PDFFont
	x: number
	y: number
	stamp: NotarialStamp
}): number {
	const { page, font, bold, x, stamp } = args
	const y = args.y
	const boxHeight = 58
	page.drawRectangle({
		x,
		y: y - boxHeight,
		width: 250,
		height: boxHeight,
		borderColor: rgb(0.1, 0.1, 0.1),
		borderWidth: 1,
	})
	page.drawText("ELECTRONIC NOTARIAL SEAL", { x: x + 10, y: y - 18, size: 8, font: bold })
	// Sanitised: a Filipino name carrying "ñ" would otherwise throw inside pdf-lib's
	// standard-font encoder and fail the whole notarization.
	page.drawText(sanitizeForStandardFont(stamp.seal.enp_name), {
		x: x + 10,
		y: y - 33,
		size: 10,
		font: bold,
	})
	if (stamp.seal.enp_role_number?.trim()) {
		page.drawText(sanitizeForStandardFont(stamp.seal.enp_role_number), {
			x: x + 10,
			y: y - 47,
			size: 9,
			font,
		})
	}
	return y - boxHeight - 14
}

async function drawVerificationQr(args: {
	doc: PDFDocument
	page: PDFPage
	font: PDFFont
	x: number
	y: number
	verifyUrl: string
}): Promise<void> {
	const { doc, page, font, x, verifyUrl } = args
	const dataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 220 })
	const png = await doc.embedPng(Buffer.from(dataUrl.split(",")[1] ?? "", "base64"))
	const size = 96
	const y = Math.max(args.y - size, MARGIN)
	page.drawImage(png, { x, y, width: size, height: size })
	page.drawText("Scan to verify this notarial act", {
		x: x + size + 12,
		y: y + size - 12,
		size: 8,
		font,
	})
	for (const [i, line] of wrap(verifyUrl, font, 7, 260).entries()) {
		page.drawText(line, { x: x + size + 12, y: y + size - 26 - i * 10, size: 7, font })
	}
}

/**
 * pdf-lib throws on characters outside the standard font's encoding, which would
 * turn one unusual character in an address into a failed notarization. Substitute
 * rather than fail.
 */
export function sanitizeForStandardFont(value: string): string {
	return value
		.replace(/[‘’‛]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[–—]/g, "-")
		.replace(/…/g, "...")
		.replace(/ /g, " ")
		.replace(/[^\x20-\x7E]/g, "?")
}

function wrap(value: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const safe = sanitizeForStandardFont(value)
	const words = safe.split(/\s+/).filter(Boolean)
	if (!words.length) return []
	const lines: string[] = []
	let current = words[0]!
	for (const word of words.slice(1)) {
		const candidate = `${current} ${word}`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
			current = candidate
		} else {
			lines.push(current)
			current = word
		}
	}
	lines.push(current)
	return lines
}
