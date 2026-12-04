import {
	closePath,
	fill,
	lineTo,
	moveTo,
	PDFDocument,
	PDFName,
	PDFString,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	setFillingColor,
	StandardFonts,
	type PDFFont,
} from "pdf-lib"
import QRCode from "qrcode"

import { formatVerificationCode } from "./verification-code.js"

export type StampOptions = {
	/** Canonical 10-symbol code, as returned by `generateVerificationCode`. */
	code: string
	/** Absolute URL of the public verification page, e.g. `https://host/verify`. */
	verifyUrl: string
	/**
	 * Append the dedicated QR sheet. Default true.
	 *
	 * A notarized copy already draws the same deep link on the frame and the
	 * jurat, so it passes `false` and the page count stays original + jurat.
	 */
	appendQrSheet?: boolean
	/**
	 * Footer placement. Default `"split"`: verification text on the left, the
	 * page label on the right.
	 *
	 * `"left"` keeps the verification text at the bottom-left and does not
	 * draw a second page label. The notarial frame already prints
	 * "Page i of N" in the centre of that same baseline.
	 */
	footerAlign?: "split" | "left"
}

export type StampResult = {
	/** The stamped PDF. Seal these bytes, not the ones that went in. */
	bytes: Buffer
	/**
	 * Pages in the document.
	 *
	 * Returned rather than left for the caller to re-derive: the stamper has
	 * already parsed the PDF, and recording the count alongside the seal is
	 * what lets a holder of a printed copy detect a removed page.
	 */
	pageCount: number
}

const MARGIN = 28
const FOOTER_SIZE = 6.5
const FOOTER_BASELINE = 16
const QR_QUIET_MODULES = 2

/**
 * Large enough to scan off paper. At 110pt a 29-module symbol gives roughly
 * 1.3mm per module, comfortably above the ~0.5mm most phone cameras need from
 * a 300dpi print. This is why the QR cannot live in the page margin.
 */
const QR_SIZE = 110

const SHEET_MARGIN = 48

const INK = rgb(0.08, 0.09, 0.11)
/** Secondary label grey shared with the jurat details column. */
export const MUTED = rgb(0.42, 0.45, 0.5)
const RULE = rgb(0.85, 0.87, 0.89)
const FOOTER_INK = rgb(0.45, 0.47, 0.52)
/** Pure black: the most contrast a scanner can get from the page. */
const QR_INK = rgb(0, 0, 0)
const PAPER = rgb(1, 1, 1)

/**
 * Stamps the verification code and a link to the verification page onto a
 * signed PDF.
 *
 * Must run *before* the document is sealed. The seal has to cover the exact
 * bytes a recipient receives, and stamping changes them — sealing first and
 * stamping second would publish a fingerprint that never matches the file
 * anyone actually gets.
 *
 * The stamp is discovery, not proof. It tells a recipient that a verification
 * channel exists and where to find it; whether their copy is unaltered is
 * answered by hashing the file, not by reading the footer. A tamperer can edit
 * the footer as easily as the rest of the page, which is exactly why the page
 * it points at reports the fingerprint rather than trusting the code.
 *
 * A dedicated sheet is appended for the QR rather than overlaying it on the
 * last page. A scannable symbol needs ~110pt, which reaches well into content
 * territory, and it has to be drawn on an opaque background to stay readable —
 * so overlaying would silently erase a block of whatever was underneath. The
 * footers stay in the bottom margin, where that risk does not exist.
 *
 * Throws if the PDF cannot be parsed — callers are expected to fall back to
 * the unstamped copy rather than fail a signature.
 */
export async function stampVerification(
	pdfBytes: Buffer | Uint8Array,
	options: StampOptions
): Promise<StampResult> {
	const pdf = await PDFDocument.load(pdfBytes)
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const appendQrSheet = options.appendQrSheet !== false
	const footerAlign = options.footerAlign ?? "split"

	const displayCode = formatVerificationCode(options.code)
	const deepLink = `${options.verifyUrl.replace(/\/$/, "")}/${displayCode}`
	const footerText = `Verify this document at ${stripScheme(options.verifyUrl)}  ·  Code ${displayCode}`

	// Appended before numbering, so the page labels count it. An uncounted
	// trailing sheet could be removed without the numbering revealing anything.
	const summary = appendQrSheet
		? addVerificationSheet(pdf, {
				displayCode,
				verifyUrl: options.verifyUrl,
				font,
				bold,
			})
		: null

	const pages = pdf.getPages()

	for (const [index, page] of pages.entries()) {
		const { width } = page.getSize()
		const textWidth = font.widthOfTextAtSize(footerText, FOOTER_SIZE)

		// Right-aligned and on every page, because this is the only defence a
		// printed stack has against a page being quietly removed or inserted.
		// Riffling a stack and reading down the right edge makes a gap obvious
		// without any network access. The notarial frame owns that label, so
		// `footerAlign: "left"` leaves the corner to the verification text.
		const pageLabel = `Page ${index + 1} of ${pages.length}`
		const pageLabelWidth = font.widthOfTextAtSize(pageLabel, FOOTER_SIZE)
		const pageLabelX = width - MARGIN - pageLabelWidth
		const drawPageLabel = footerAlign !== "left"

		// Behind the footer, so the text stays legible over dark page content.
		drawBacking(page, MARGIN - 3, textWidth + 6)
		if (drawPageLabel) {
			drawBacking(page, pageLabelX - 3, pageLabelWidth + 6)
		}

		page.drawText(footerText, {
			x: MARGIN,
			y: FOOTER_BASELINE,
			size: FOOTER_SIZE,
			font,
			color: FOOTER_INK,
		})

		if (drawPageLabel) {
			page.drawText(pageLabel, {
				x: pageLabelX,
				y: FOOTER_BASELINE,
				size: FOOTER_SIZE,
				font,
				color: FOOTER_INK,
			})
		}

		const linkRight = drawPageLabel
			? Math.min(MARGIN + textWidth, pageLabelX - 6)
			: MARGIN + textWidth
		addLinkAnnotation(pdf, page, deepLink, [
			MARGIN,
			FOOTER_BASELINE - 2,
			// Never extend under the page label, or clicking it would follow the
			// link instead of letting the reader select the text.
			linkRight,
			FOOTER_BASELINE + FOOTER_SIZE + 2,
		])
	}

	if (summary) {
		drawLinkedQrCode(summary.page, deepLink, { x: summary.qrX, y: summary.qrY, size: QR_SIZE })
		summary.page.drawText(
			`This document has ${pages.length} pages, numbered in the footer of each.`,
			{
				x: SHEET_MARGIN,
				y: summary.noteY,
				size: 9,
				font,
				color: MUTED,
			}
		)
	}

	return { bytes: Buffer.from(await pdf.save()), pageCount: pages.length }
}

/** An opaque strip behind footer text, so it stays readable over dark content. */
function drawBacking(page: ReturnType<PDFDocument["getPages"]>[number], x: number, width: number) {
	page.drawRectangle({
		x,
		y: FOOTER_BASELINE - 3,
		width,
		height: FOOTER_SIZE + 5,
		color: PAPER,
		opacity: 0.85,
	})
}

/** `https://host/verify` → `host/verify`, which reads better in a footer. */
function stripScheme(url: string): string {
	return url.replace(/^https?:\/\//, "").replace(/\/$/, "")
}

/**
 * Makes a rectangle of the page clickable.
 *
 * Appends to any existing `/Annots` rather than replacing it: the signed PDF
 * may already carry link or widget annotations, and overwriting the array
 * would silently delete them.
 */
export function addLinkAnnotation(
	pdf: PDFDocument,
	page: ReturnType<PDFDocument["getPages"]>[number],
	url: string,
	rect: [number, number, number, number]
) {
	const annotation = pdf.context.register(
		pdf.context.obj({
			Type: "Annot",
			Subtype: "Link",
			Rect: rect,
			// No visible border: the footer text already reads as a link.
			Border: [0, 0, 0],
			// Print (bit 3). PDF/A forbids annotations without it, and the seal's
			// Ghostscript PDF/A-2b pass (-dPDFACompatibilityPolicy=1) drops every
			// link that lacks it, so the QR stopped being clickable in the sealed copy.
			F: 4,
			A: {
				Type: "Action",
				S: "URI",
				URI: PDFString.of(url),
			},
		})
	)

	const existing = page.node.Annots()

	if (existing) {
		existing.push(annotation)
		return
	}

	page.node.set(PDFName.of("Annots"), pdf.context.obj([annotation]))
}

/**
 * Draws the deep-link QR in `box` and lays a clickable link over the same square.
 *
 * A reader on screen can then click the symbol instead of scanning it with a
 * phone. The link is an annotation, not page content, so the drawn symbol is
 * byte-identical to {@link drawQrCode}. Only absolute http(s) targets get a
 * link; anything else (a placeholder, plain seal text) just draws.
 *
 * Call it only where `url` is final. A render-time placeholder that is later
 * erased and redrawn would leave its annotation behind, pointing at the
 * placeholder.
 *
 * `linkRect` is for a QR drawn under a transform (a rotated or cropped page):
 * the annotation's `/Rect` is in default user space, which the content
 * stream's `cm` does not move, so the caller passes the box mapped back.
 */
export function drawLinkedQrCode(
	page: ReturnType<PDFDocument["getPages"]>[number],
	url: string,
	box: { x: number; y: number; size: number },
	options?: { linkRect?: [number, number, number, number] }
) {
	drawQrCode(page, url, box)
	if (!/^https?:\/\//i.test(url)) return
	addLinkAnnotation(
		page.doc,
		page,
		url,
		options?.linkRect ?? [box.x, box.y, box.x + box.size, box.y + box.size]
	)
}

/**
 * Appends the verification sheet and returns where its remaining pieces go.
 *
 * The QR and the page-count line are drawn by the caller, because both depend
 * on the final page total — and that is only known once this sheet itself has
 * been added.
 */
function addVerificationSheet(
	pdf: PDFDocument,
	content: { displayCode: string; verifyUrl: string; font: PDFFont; bold: PDFFont }
) {
	const [first] = pdf.getPages()
	// Match the document rather than defaulting to A4, so the appended sheet
	// does not come out of the printer a different size from the rest.
	const size: [number, number] = first
		? [first.getSize().width, first.getSize().height]
		: [595.28, 841.89]

	const page = pdf.addPage(size)
	const [width, height] = size
	const { font, bold } = content

	let y = height - SHEET_MARGIN - 18
	page.drawText("Document verification", { x: SHEET_MARGIN, y, size: 18, font: bold, color: INK })

	y -= 12
	page.drawLine({
		start: { x: SHEET_MARGIN, y },
		end: { x: width - SHEET_MARGIN, y },
		thickness: 0.75,
		color: RULE,
	})

	y -= 20
	page.drawText("This page was added automatically when the document was signed.", {
		x: SHEET_MARGIN,
		y,
		size: 9,
		font,
		color: MUTED,
	})

	y -= 30
	page.drawText("VERIFICATION CODE", { x: SHEET_MARGIN, y, size: 8, font: bold, color: MUTED })

	y -= 24
	page.drawText(content.displayCode, { x: SHEET_MARGIN, y, size: 20, font: bold, color: INK })

	y -= 16
	page.drawText(stripScheme(content.verifyUrl), {
		x: SHEET_MARGIN,
		y,
		size: 10,
		font,
		color: MUTED,
	})

	// The QR occupies a fixed block on the left; its instructions sit beside it
	// rather than above or below, so neither can land on top of the other.
	const qrY = y - 20 - QR_SIZE
	const asideX = SHEET_MARGIN + QR_SIZE + 20
	let asideY = qrY + QR_SIZE - 10

	for (const line of [
		"Scan this code to open the verification",
		"page for this document, or type the",
		"address above and enter the code by",
		"hand.",
	]) {
		page.drawText(line, { x: asideX, y: asideY, size: 9.5, font, color: INK })
		asideY -= 14
	}

	y = qrY - 30

	for (const line of [
		"A match confirms the file is byte-for-byte what was sealed at signing time.",
		"Paper cannot be checked this way: printing discards the bytes the fingerprint covers.",
		"For a printed copy, compare what the verification page reports against these sheets,",
		"and ask the sender for the signed PDF if you need certainty.",
	]) {
		page.drawText(line, { x: SHEET_MARGIN, y, size: 9, font, color: MUTED })
		y -= 13
	}

	return { page, qrX: SHEET_MARGIN, qrY, noteY: y - 10 }
}

/**
 * Dark modules of the symbol, merged into the fewest rectangles that cover them.
 *
 * Adjacent modules in a row become one run, and runs that sit directly on top of
 * an identical run in the next row grow downward instead of starting again.
 * Rectangles are returned in module units, `[column, row, width, height]`, so the
 * caller decides the scale.
 */
function mergeDarkModules(
	isDark: (row: number, column: number) => boolean,
	moduleCount: number
): Array<[number, number, number, number]> {
	const merged: Array<[number, number, number, number]> = []
	// Runs still growing, keyed by where they start and how long they are.
	let open = new Map<string, [number, number, number, number]>()

	for (let row = 0; row < moduleCount; row++) {
		const next = new Map<string, [number, number, number, number]>()
		let column = 0

		while (column < moduleCount) {
			if (!isDark(row, column)) {
				column++
				continue
			}

			const start = column
			while (column < moduleCount && isDark(row, column)) {
				column++
			}

			const key = `${start}:${column - start}`
			const above = open.get(key)

			if (above) {
				above[3] += 1
				next.set(key, above)
				open.delete(key)
			} else {
				const run: [number, number, number, number] = [start, row, column - start, 1]
				merged.push(run)
				next.set(key, run)
			}
		}

		open = next
	}

	return merged
}

/**
 * Draws the deep link as a QR code filling `box`.
 *
 * Rendered as vector paths rather than an embedded image: it keeps the output
 * sharp at any zoom or print resolution, and avoids rasterising at a DPI we
 * would have to guess. The quiet zone is reserved inside `box.size`.
 *
 * All dark modules go into ONE filled path, not one rectangle per module. A
 * viewer anti-aliases every filled shape on its own, so two neighbouring squares
 * that share an edge each cover that edge only partly and the background shows
 * through as a faint seam. Zoomed out, the seams make the symbol look grey,
 * blurred and uneven. Inside a single path the coverage of a shared edge is
 * summed before it is painted, so the edge disappears. Pure black on pure white
 * gives the scanner the most contrast the page can offer.
 */
export function drawQrCode(
	page: ReturnType<PDFDocument["getPages"]>[number],
	url: string,
	box: { x: number; y: number; size: number }
) {
	// Medium correction: ~15% of the symbol can be damaged and still decode,
	// which covers the scuffing a printed and re-scanned page picks up.
	const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" })

	const moduleCount = modules.size
	const quietZone = QR_QUIET_MODULES
	const moduleSize = box.size / (moduleCount + quietZone * 2)

	page.drawRectangle({
		x: box.x,
		y: box.y,
		width: box.size,
		height: box.size,
		color: PAPER,
	})

	const rectangles = mergeDarkModules(
		(row, column) => Boolean(modules.get(row, column)),
		moduleCount
	)

	if (rectangles.length === 0) {
		return
	}

	// Every subpath winds the same way, so overlapping areas can never cancel
	// out under the non-zero rule.
	const operators = [pushGraphicsState(), setFillingColor(QR_INK)]

	for (const [column, row, width, height] of rectangles) {
		const left = box.x + (column + quietZone) * moduleSize
		const right = left + width * moduleSize
		// PDF y grows upward while QR rows run downward, so the row index
		// is mirrored. Getting this wrong produces a vertically flipped
		// symbol that most scanners still read, which makes it a bug that
		// survives casual testing.
		const top = box.y + box.size - (row + quietZone) * moduleSize
		const bottom = top - height * moduleSize

		operators.push(
			moveTo(left, bottom),
			lineTo(left, top),
			lineTo(right, top),
			lineTo(right, bottom),
			closePath()
		)
	}

	operators.push(fill(), popGraphicsState())
	page.pushOperators(...operators)
}