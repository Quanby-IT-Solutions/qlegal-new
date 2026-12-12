import { PDFDocument, StandardFonts, type PDFFont } from "pdf-lib"

import { certificateClauseSections } from "@repo/qsign-contracts/jurat-layout"

import { mapRectToPage, wideLeftMarginWidth } from "./certificate-layout-v11.js"
import type { CertificateLayout, Rect } from "./certificate-layout.js"
import { V11_CLAUSE_METRICS, v11ClauseFacts } from "./certificate-v11-render.js"
import { wrapClauseParagraph } from "./clause-paragraphs.js"
import { A4_PAGE_HEIGHT } from "./frame-geometry.js"
import { v11Values, type CertificatePrefill } from "./render-certificate-template.js"

/**
 * QLegal host patch: where the Contract Affecting Land certificate's fields go.
 *
 * The host places these as ordinary fields when the ENP opens the editor: the
 * ENP can move and resize them, and types the values or the parties sign them
 * as on any page. Nothing here is printed.
 *
 * Every box is a signing-field box: top-left origin on the A4 page the editor
 * and the merge use, in pt.
 */
export type CertificateFieldBox = {
	x: number
	y: number
	width: number
	height: number
	rotation: 0 | 270
}

export type LandBlankKey = "pages_text" | "pages_number" | "parcels_text" | "parcels_number"

/** In the order the clause prints them. */
export const LAND_BLANK_KEYS: readonly LandBlankKey[] = [
	"pages_text",
	"pages_number",
	"parcels_text",
	"parcels_number",
]

/**
 * A text field's box around a printed blank, in the body's own pt (before the
 * wide-margin scale). The merge sets typed text a fifth of the box height above
 * its bottom edge, so a bottom just under the baseline puts the ENP's words on
 * the printed underscores, at about the clause's own size.
 */
export const LAND_BLANK_FIELD = {
	height: 14.4,
	belowBaseline: 2.2,
} as const

/** The margin signature boxes, page pt (top-left origin x, from the page edge). */
export const LAND_MARGIN_SIGNATURE = {
	/** Inside the empty margin, clear of the page edge and of the body. */
	x0: 28,
	x1: 72,
	/** Padding above the first box and below the last. */
	pad: 3,
	/** Space between two boxes. */
	gap: 6,
	/** A lone party does not get a box the height of the page. */
	maxHeight: 132,
} as const

type Faces = { regular: PDFFont; bold: PDFFont }

async function clauseFaces(): Promise<Faces> {
	const pdf = await PDFDocument.create()
	return {
		regular: pdf.embedStandardFont(StandardFonts.TimesRoman),
		bold: pdf.embedStandardFont(StandardFonts.TimesRomanBold),
	}
}

type PlacedRun = { text: string; font: PDFFont; x: number; baseline: number; size: number }

/**
 * Every run of the clause's closing paragraphs where {@link drawClauseParagraphs}
 * sets it: the same wrap, the same shrink and the same justification, in the
 * rect's own space. Nothing is drawn.
 */
function placeClauseRuns(
	rect: Rect,
	paragraphs: Parameters<typeof wrapClauseParagraph>[0][],
	faces: Faces
): PlacedRun[] {
	const set = V11_CLAUSE_METRICS
	const room = rect.width + set.wrapTolerance
	let size: number = set.size
	let leading: number = set.leading
	let laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, room))
	const heightOf = (lines: number) =>
		size + (lines - 1) * leading + (paragraphs.length - 1) * set.paragraphGap
	while (heightOf(laidOut.flat().length) > rect.height && size > 6) {
		size -= 0.5
		leading = size * (set.leading / set.size)
		laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, room))
	}

	const placed: PlacedRun[] = []
	let baseline = rect.y + rect.height - size
	for (const lines of laidOut) {
		lines.forEach((words, index) => {
			const last = index === lines.length - 1
			const runs = words.flat()
			const natural = runs.reduce(
				(sum, run, i) =>
					sum +
					run.font.widthOfTextAtSize(i === runs.length - 1 ? run.text.trimEnd() : run.text, size),
				0
			)
			const extra = last || words.length < 2 ? 0 : (rect.width - natural) / (words.length - 1)
			let x = rect.x
			words.forEach((word, wordIndex) => {
				word.forEach((run, runIndex) => {
					const isLineEnd = wordIndex === words.length - 1 && runIndex === word.length - 1
					const text = isLineEnd ? run.text.trimEnd() : run.text
					placed.push({ text, font: run.font, x, baseline, size })
					x += run.font.widthOfTextAtSize(text, size)
				})
				x += extra
			})
			baseline -= leading
		})
		baseline -= set.paragraphGap
	}
	return placed
}

const TEXT_BLANK = /^_+$/
const NUMBER_BLANK = /^\(_+\)$/

/**
 * The four text fields of the land certificate, on its printed blanks: the
 * words on each "______" line and the figure inside each "(__)", pages then
 * parcels. Found where the clause is actually set, line wrapping and the
 * justification included, then carried onto the page with the body's scale.
 *
 * Empty for any layout without the land clause, for custom wording (it has no
 * such blanks), and when the blanks cannot all be found.
 */
export async function landBlankFieldBoxes(
	layout: CertificateLayout,
	prefill?: CertificatePrefill
): Promise<Array<{ key: LandBlankKey } & CertificateFieldBox>> {
	if (layout.clause !== "ACKNOWLEDGMENT_LAND") return []
	if (prefill?.clauseOverride) return []
	const base = layout.body?.base ?? layout
	const rect = base.rects.clauseClosing
	if (!rect) return []
	const values = prefill
		? v11Values(base, prefill)
		: { swornDate: "", signerRows: [] as Array<null> }
	const sections = certificateClauseSections(layout.clause, v11ClauseFacts(values))
	if (sections.closing.length === 0) return []
	const faces = await clauseFaces()
	const runs = placeClauseRuns(rect, sections.closing, faces)

	const blanks: Rect[] = []
	const numbers: Rect[] = []
	for (const run of runs) {
		const text = run.text.trimEnd()
		const bottom = run.baseline - LAND_BLANK_FIELD.belowBaseline
		if (TEXT_BLANK.test(text)) {
			blanks.push({
				x: run.x,
				y: bottom,
				width: run.font.widthOfTextAtSize(text, run.size),
				height: LAND_BLANK_FIELD.height,
			})
		} else if (NUMBER_BLANK.test(text)) {
			const open = run.font.widthOfTextAtSize("(", run.size)
			numbers.push({
				x: run.x + open,
				y: bottom,
				width: run.font.widthOfTextAtSize(text.slice(1, -1), run.size),
				height: LAND_BLANK_FIELD.height,
			})
		}
	}
	if (blanks.length !== 2 || numbers.length !== 2) return []

	const toField = (key: LandBlankKey, body: Rect) => {
		const page = layout.body ? mapRectToPage(body, layout.body) : body
		return {
			key,
			x: page.x,
			y: A4_PAGE_HEIGHT - page.y - page.height,
			width: page.width,
			height: page.height,
			rotation: 0 as const,
		}
	}
	return [
		toField("pages_text", blanks[0]!),
		toField("pages_number", numbers[0]!),
		toField("parcels_text", blanks[1]!),
		toField("parcels_number", numbers[1]!),
	]
}

/**
 * One signature box per party (each principal, then each witness) in the land
 * certificate's wide, empty left margin, top to bottom along the body, rotated
 * 270 so the signature runs bottom-to-top as in the Supreme Court's Template 2.
 * `count` boxes share the body's height; each is at most
 * {@link LAND_MARGIN_SIGNATURE.maxHeight}.
 *
 * Empty for a layout without the wide margin or for no parties.
 */
export function landMarginSignatureFieldBoxes(
	layout: CertificateLayout,
	count: number
): CertificateFieldBox[] {
	const n = Math.trunc(count)
	if (!layout.body || n < 1) return []
	const M = LAND_MARGIN_SIGNATURE
	const x1 = Math.min(M.x1, wideLeftMarginWidth() - 4)
	const top = A4_PAGE_HEIGHT - layout.bounds.top
	const bottom = A4_PAGE_HEIGHT - layout.bounds.bottom
	const room = bottom - top - 2 * M.pad - (n - 1) * M.gap
	const height = Math.max(0, Math.min(M.maxHeight, room / n))
	if (height < 24) return []
	return Array.from({ length: n }, (_unused, index) => ({
		x: M.x0,
		y: top + M.pad + index * (height + M.gap),
		width: x1 - M.x0,
		height,
		rotation: 270 as const,
	}))
}
