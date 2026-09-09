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

import { SUPREME_COURT_SEAL_PNG_BASE64 } from "./supreme-court-seal"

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
	seal: {
		type: string
		enp_name: string
		enp_role_number: string
		/**
		 * The notary's signature, base64 PNG, when one is on file.
		 *
		 * **Optional, and the certificate renders without it.** The stamp payload describes
		 * who the notary is rather than what their hand looks like, and no current caller
		 * supplies this — the approved design reserves the space, so it is declared here and
		 * left clear until a caller fills it. An instrument carrying every legal particular
		 * and no signature graphic is still the instrument.
		 */
		signature_png_base64?: string
	}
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
 * The rows of the certificate table, in the order the approved design prints them.
 *
 * **Composite rows, not one row per stored field.** The design groups related particulars
 * onto a single line joined by ` & ` — "PTR No. & Place of Issuance & Date of Issuance"
 * carries three values — because that is how a notary reads them back and how the printed
 * instrument has always set them. Splitting them into nine atomic rows, as this did before,
 * produced a longer table that said the same thing in an order nobody checks against.
 *
 * Three of these labels are deliberately worded to match `SEAL_POSITIVE_MARKERS` in
 * `doconchain-sealed-pdf-heuristic.ts` — "ENP Name:", "Mode of Electronic Notarization",
 * and the "Electronic Notary Public" line in the header above. That heuristic is what
 * `requireReadableSeal` uses to prove a PDF is sealed, and it needs only one to match, so
 * the approved wording satisfies it without the check being loosened.
 */
const CERTIFICATE_ROWS: Array<[label: string, keys: string[], joiner?: string[]]> = [
	["ENP Name:", ["atty_name"]],
	["Roll of Attorney's No:", ["roll_no"]],
	["Commission No. & Validity of Commission", ["commission_no", "commission_no_valid_until"]],
	[
		"PTR No. & Place of Issuance & Date of Issuance:",
		["PTR_no", "PTR_no_location", "PTR_no_date"],
	],
	["IBP Membership No.:", ["IBP_no"]],
	["ENP's email address:", ["email_address"]],
	["ENP's business address:", ["business_address"]],
	[
		"MCLE Compliance No. & Date & Compliance Note:",
		["MCLE_no", "MCLE_no_date_valid", "MCLE_no_date_until"],
		// The approved design prefixes the third value, so the line reads as a sentence
		// rather than as three dates in a row.
		["", "", "Valid until "],
	],
	["Mode of Electronic Notarization:", ["mode_of_notarization"]],
]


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

	// ── The approved certificate layout ─────────────────────────────────────────
	//
	// Every coordinate below is measured out of the design the Client approved, on its
	// 612 x 792 page — not estimated from a screenshot. `scale` carries them onto A4 or any
	// other stock without changing the proportions, because a notarial instrument that
	// reflows by paper size is a different document each time it is printed.
	const REF_W = 612
	const REF_H = 792

	const [first] = doc.getPages()
	const { width, height } = first!.getSize()
	const page = doc.addPage([width, height])

	const scale = Math.min(width / REF_W, height / REF_H)
	// Centred when the stock is wider than the reference, and pinned to the top when it is
	// taller: the header must sit where a reader expects it, not float mid-page.
	const offsetX = (width - REF_W * scale) / 2
	const offsetY = height - REF_H * scale

	const X = (x: number): number => offsetX + x * scale
	const Y = (y: number): number => offsetY + y * scale
	const S = (v: number): number => v * scale

	// Serif for the header, sans for the body — as the approved design sets it. Standard
	// faces, so a page of plain text embeds no font subset.
	const serif = await doc.embedFont(StandardFonts.TimesRoman)
	const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold)
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const italic = await doc.embedFont(StandardFonts.HelveticaOblique)
	const black = rgb(0, 0, 0)

	/**
	 * Draws text centred on [cx], shrinking it to fit [maxWidth] when one is given.
	 *
	 * **The header has a seal on its left and a QR on its right**, and a notary with a long
	 * name — "Ma. Consuelo Bernardette Villanueva-Hernandez" is not unusual here — ran
	 * straight over both. Shrinking keeps the line centred and legible where truncation
	 * would abbreviate the one thing on the certificate that must not be abbreviated.
	 */
	const centred = (
		text: string,
		cx: number,
		y: number,
		size: number,
		face: PDFFont,
		maxWidth?: number
	): void => {
		const clean = sanitizeForStandardFont(text)
		let pt = S(size)
		if (maxWidth !== undefined) {
			const limit = S(maxWidth)
			// Floors at 7pt: below that the name stops being readable in print, and a name
			// too long for 7pt is a data problem rather than a layout one.
			while (pt > S(7) && face.widthOfTextAtSize(clean, pt) > limit) pt -= S(0.5)
		}
		const w = face.widthOfTextAtSize(clean, pt)
		page.drawText(clean, { x: X(cx) - w / 2, y: Y(y), size: pt, font: face, color: black })
	}

	const info: Record<string, string> = {
		...stamp.notary_info,
		// The heuristic expects commission number and validity on one labelled line.
		commission_no_and_validity: [
			stamp.notary_info.commission_no?.trim(),
			stamp.notary_info.commission_no_valid_until?.trim(),
		]
			.filter(Boolean)
			.join(" — valid until "),
	}

	const enpName = stamp.seal.enp_name?.trim() || info.atty_name?.trim() || ""
	const rollLine = info.roll_no?.trim() ? `Roll of Attorney's No.: ${info.roll_no.trim()}` : ""
	const CENTRE = REF_W / 2

	// ── Header panel ────────────────────────────────────────────────────────────
	page.drawRectangle({
		x: X(64.26),
		y: Y(597.96),
		width: S(483.48),
		height: S(126.72),
		borderColor: black,
		borderWidth: Math.max(S(1), 0.5),
	})

	try {
		const seal = await doc.embedPng(Buffer.from(SUPREME_COURT_SEAL_PNG_BASE64, "base64"))
		page.drawImage(seal, { x: X(84.26), y: Y(611.96), width: S(98.72), height: S(98.72) })
	} catch {
		// Artwork that will not decode costs its own space, never the certificate's text.
	}

	// The notary's signature, when the payload carries one.
	//
	// **Optional by design.** `buildDoconchainDocumentStampJson` describes who the notary
	// is, not what their hand looks like, so the space is left clear rather than the
	// certificate refused — an instrument with every legal particular and no signature
	// graphic is still the instrument; no instrument at all is not.
	const signature = stamp.seal.signature_png_base64?.trim()
	if (signature) {
		try {
			const png = await doc.embedPng(Buffer.from(signature, "base64"))
			page.drawImage(png, { x: X(259), y: Y(663.68), width: S(94), height: S(47) })
		} catch {
			// As above.
		}
	}

	// The clear span between the seal and the commission QR.
	const HEADER_MAX = 250
	if (enpName) centred(enpName, CENTRE, 660.68, 12, serifBold, HEADER_MAX)
	if (rollLine) centred(rollLine, CENTRE, 630.68, 12, serif, HEADER_MAX)
	centred("Electronic Notary Public", CENTRE, 615.68, 12, serifBold)
	centred("Republic of the Philippines", CENTRE, 600.68, 12, serifBold)

	const commissionUrl = info.commission_status_url?.trim() || info.quanby_url?.trim()
	if (commissionUrl) {
		await drawQr({
			doc,
			page,
			font: serif,
			url: commissionUrl,
			x: X(441.02),
			y: Y(630.96),
			size: S(74.72),
			caption: "ENP Commission Status",
			captionSize: S(9),
			captionY: Y(625.96),
		})
	}

	// ── Title and the centred identity block ────────────────────────────────────
	centred("Notarial Certificate", CENTRE, 510.84, 16, font)
	if (enpName) centred(enpName, CENTRE, 467.28, 12, font)
	if (rollLine) centred(rollLine, CENTRE, 447.48, 12, font)
	centred("Electronic Notary Public", CENTRE, 434.02, 12, font)
	centred("Republic of the Philippines", CENTRE, 418.18, 12, font)

	// ── The field table ─────────────────────────────────────────────────────────
	//
	// Labels at 64.26, values at 253.98, rows 18pt apart and wrapped lines 12pt — the
	// pitches the approved design uses. A row that wraps pushes the rows beneath it down by
	// exactly one line, which is what keeps the columns aligned for a notary whose business
	// address runs long.
	const LABEL_X = 64.26
	const VALUE_X = 253.98
	const LABEL_MAX = VALUE_X - LABEL_X - 8
	// Stops short of the verification QR at x=455.7 rather than running beneath it.
	const VALUE_MAX = 447 - VALUE_X
	const ROW_GAP = 18
	const WRAP_GAP = 12
	const FOOTER_TOP = 170

	// **Measured before anything is drawn, so no row is ever dropped.**
	//
	// This used to simply stop when it reached the footer, which silently omitted whatever
	// came last — for a long-named notary that was `Mode of Electronic Notarization`, a
	// particular the certificate is required to state and one of the four markers
	// `requireReadableSeal` proves a document by. A tighter table is a cosmetic cost; a
	// missing particular is a defective instrument.
	const TABLE_TOP = 380.16
	const rows = composeCertificateRows(info).map(({ label, value }) => {
		const labelLines = wrap(sanitizeForStandardFont(label), font, S(10), S(LABEL_MAX))
		const valueLines = wrapHard(sanitizeForStandardFont(value), font, S(10), S(VALUE_MAX))
		return { labelLines, valueLines, used: Math.max(labelLines.length, valueLines.length) }
	})

	const needed = rows.reduce((t, r) => t + ROW_GAP + (r.used - 1) * WRAP_GAP, 0)
	// Closes the air between rows rather than shrinking the type: every particular stays at
	// its own size and only the spacing gives. Floored so the table never becomes a block.
	const squeeze = needed > TABLE_TOP - FOOTER_TOP
		? Math.max((TABLE_TOP - FOOTER_TOP) / needed, 0.6)
		: 1
	const rowGap = ROW_GAP * squeeze
	const wrapGap = WRAP_GAP * squeeze

	let rowY = TABLE_TOP
	for (const { labelLines, valueLines, used } of rows) {
		for (const [i, line] of labelLines.entries()) {
			page.drawText(line, {
				x: X(LABEL_X),
				y: Y(rowY - i * wrapGap),
				size: S(10),
				font,
				color: black,
			})
		}
		for (const [i, line] of valueLines.entries()) {
			page.drawText(line, {
				x: X(VALUE_X),
				y: Y(rowY - i * wrapGap),
				size: S(10),
				font,
				color: black,
			})
		}
		rowY -= rowGap + (used - 1) * wrapGap
	}

	const verifyUrl = info.quanby_url?.trim()
	if (verifyUrl) {
		await drawQr({
			doc,
			page,
			font,
			url: verifyUrl,
			x: X(455.7),
			y: Y(221.8),
			size: S(90),
			caption: "Document Verification",
			captionSize: S(8),
			captionY: Y(209.76),
		})
	}

	// ── Doc./Page./Book./Series ─────────────────────────────────────────────────
	//
	// The register block, italic on its last line as the approved design sets it. This is
	// what a notary reads back when reconciling the electronic notarial book.
	let bookY = 154
	for (const [label, value] of [
		["Doc. No.", info.doc_no],
		["Page No.", info.page_no],
		["Book No.", info.book_no],
	] as Array<[string, string | undefined]>) {
		if (!value?.trim()) continue
		page.drawText(`${label} ${sanitizeForStandardFont(value.trim())};`, {
			x: X(72),
			y: Y(bookY),
			size: S(10),
			font,
			color: black,
		})
		bookY -= 12
	}
	if (info.series_of?.trim()) {
		page.drawText(`Series of ${sanitizeForStandardFont(info.series_of.trim())}.`, {
			x: X(72),
			y: Y(bookY),
			size: S(10),
			font: italic,
			color: black,
		})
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


/**
 * Draws a QR code with its caption centred beneath it.
 *
 * The approved design carries two — commission status inside the header panel, document
 * verification beside the field table — and one helper draws both. Two codes at different
 * margins or caption weights would read as two systems that happen to share a page.
 */
async function drawQr(args: {
	doc: PDFDocument
	page: PDFPage
	font: PDFFont
	url: string
	x: number
	y: number
	size: number
	caption: string
	captionSize: number
	captionY: number
}): Promise<void> {
	const { doc, page, font, url, x, y, size, caption, captionSize, captionY } = args
	try {
		const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 512 })
		const png = await doc.embedPng(Buffer.from(dataUrl.split(",")[1] ?? "", "base64"))
		page.drawImage(png, { x, y, width: size, height: size })
	} catch {
		// A code that will not encode loses its square rather than the page. Its caption
		// is dropped with it: a label under nothing describes nothing.
		return
	}
	const w = font.widthOfTextAtSize(caption, captionSize)
	page.drawText(caption, {
		x: x + size / 2 - w / 2,
		y: captionY,
		size: captionSize,
		font,
		color: rgb(0, 0, 0),
	})
}

/**
 * The certificate's rows, composed from the stamp payload.
 *
 * Exported and pure so the composition can be proven directly. The alternative is asserting
 * against a rendered PDF, which means inflating content streams to look for a substring —
 * a test that reads the file format rather than the decision, and that passes on the Info
 * dictionary while proving nothing about the page.
 *
 * A row whose every value is blank is dropped rather than printed empty: a certificate
 * carrying "IBP Membership No.:" and nothing after it states an absence it has no business
 * asserting.
 */
export function composeCertificateRows(
	info: Record<string, string>
): Array<{ label: string; value: string }> {
	const rows: Array<{ label: string; value: string }> = []
	for (const [label, keys, prefixes] of CERTIFICATE_ROWS) {
		const value = keys
			.map((key, i) => {
				const raw = info[key]?.trim()
				return raw ? `${prefixes?.[i] ?? ""}${raw}` : ""
			})
			.filter(Boolean)
			.join(" & ")
		if (value) rows.push({ label, value })
	}
	return rows
}

/**
 * Word wrap that also breaks a token too long to fit on its own.
 *
 * `wrap` deliberately lets an overlong single token overflow — a truncated PTR number is
 * worse than one that runs wide. That is right for a reference number and wrong for the
 * value column, which has a QR code to its right: an unbroken email address ran straight
 * underneath it. Here the token is split at the character that no longer fits, because an
 * address wrapped mid-word is still readable and one printed over a QR code is not.
 */
function wrapHard(
	value: string,
	font: PDFFont,
	size: number,
	maxWidth: number
): string[] {
	const out: string[] = []
	for (const line of wrap(value, font, size, maxWidth)) {
		if (font.widthOfTextAtSize(line, size) <= maxWidth) {
			out.push(line)
			continue
		}
		let rest = line
		while (rest && font.widthOfTextAtSize(rest, size) > maxWidth) {
			let cut = rest.length
			while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--
			out.push(rest.slice(0, cut))
			rest = rest.slice(cut)
		}
		if (rest) out.push(rest)
	}
	return out.length > 0 ? out : [""]
}
