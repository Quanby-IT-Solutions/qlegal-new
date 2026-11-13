import { rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib"

import {
	certificateClause,
	certificateClauseSections,
	type CertificateClauseKey,
	type ClauseFacts,
	type ClauseSegment,
} from "@repo/qsign-contracts/jurat-layout"

import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_V2,
	CERTIFICATE_V7,
	certificateIsPrefilled,
	certificateLayout,
	certificateStyle,
	type BlockStyle,
	type CertificateLayout,
	type Rect,
} from "./certificate-layout.js"
import { sanitizeWinAnsi, wrapText } from "./render-jurat.js"
import {
	assertRuleISealText,
	drawRuleIElectronicSeal,
	rollNumberFromSealLines,
} from "./rule-i-seal.js"
import { drawQrCode } from "./stamp-verification.js"
import { stripTextInPageRects } from "./strip-text-in-rects.js"

/** Paper. The certificate is composed on white, so this erases cleanly. */
const PAPER = rgb(1, 1, 1)

const VALUE_INK = rgb(0.08, 0.09, 0.11)

/**
 * Resolving a composed certificate at notarization.
 *
 * ## What "resolve" means
 *
 * The certificate is already in the stored document, drawn at registration
 * with dashed blue pending fields — "ENB ENTRY NO. / assigned at
 * notarization". Notarization does not append a page and does not redraw one.
 * It paints the real values INTO those boxes.
 *
 * Painting over is not enough on its own: PDF content is additive, so the
 * pending chrome would still be underneath, and a reader zooming in would see
 * "assigned at notarization" showing through the ENB number. So each
 * resolution is two steps — an opaque white rectangle covering the pending
 * box, then the value on top.
 *
 * ## The white-out must cover EXACTLY the box
 *
 * Too small and a sliver of dashed border survives around the value. Too
 * large and it erases the table rule, the neighbouring cell, or the frame.
 * Both failures are silent and only visible on the sealed artifact, which is
 * the worst possible place to find them.
 *
 * The defence is that nobody here chooses a rectangle. Every call takes its
 * rect from {@link certificateLayout}, the same pure function the template
 * used, and {@link whiteOut} is the only thing in the codebase that erases
 * certificate chrome. `resolve-certificate.spec.ts` asserts the painted
 * rectangles are exactly the layout's rects — same count, same coordinates.
 */
export type ResolvedCertificateValues = {
	/** `Doc - Page - Month - Year`, once a number has been allocated. */
	enbEntry: string
	/** The eDST label, and its reference when one was given. */
	edstLabel: string
	edstReference: string | null
	/**
	 * The five lines of the PAID eDST detail block, in printed order.
	 *
	 * Empty for NOT_PAID and EXEMPT, which assert no payment, and for any
	 * document whose layout reserves no detail area — v1-v5, where the reference
	 * number is drawn inside the header slot instead. Built by
	 * `edstDetailLines`, the one function registration and the act both call.
	 */
	edstDetails: string[]
	/**
	 * The notary, from the snapshot frozen onto the notarization.
	 *
	 * Not from their profile as it stands now: the certificate and the sealed
	 * record have to agree about the same act for ever.
	 */
	notaryName: string
	notaryRollLines: string[]
	/** Label/value pairs of the NOTARY DETAILS table, in print order. */
	notaryDetails: Array<{ label: string; value: string }>
	/** "28th day of October, 2026". */
	swornDate: string
	/**
	 * The clause's other blanks, for a v7 or v8 certificate: the document's page
	 * count (certificate included) and, on a land acknowledgment, its parcels.
	 * Ignored by v1-v6. Optional so callers that only ever see jurats need not
	 * invent values.
	 */
	clauseFacts?: { totalPages: number; parcels: number }
	/** `Digitally signed on …`. */
	signedStamp: string
	/** `IP Geolocation: …`. */
	ipLocation: string
	/**
	 * Deep link carrying the verification code, for both QR symbols.
	 *
	 * Null leaves the QR boxes erased and empty — the legacy degrade path
	 * where stamping failed and there is no code to point at.
	 */
	verifyUrl: string | null
	/**
	 * One entry per RESERVED row, in order. `name` is the affiant's.
	 *
	 * A row with no signer resolves to blank: the pending chrome is erased and
	 * nothing replaces it, leaving an empty table row. Leaving the chrome
	 * would print "provided at signing" on a sealed document that nobody is
	 * going to sign.
	 */
	signerRows: Array<{ name: string; identity: string; issuance: string } | null>
	/**
	 * Act title above the clause. Omitted redraws the layout's own title
	 * (JURAT, ACKNOWLEDGMENT, …) after the preview operators are stripped.
	 */
	title?: string
}

/**
 * Images already embedded on the document being resolved.
 *
 * Both are optional: the legacy degrade paths can reach notarization without
 * one, and a missing image must still leave its box ERASED rather than
 * showing the pending chrome on a sealed certificate.
 */
export type ResolvedCertificateImages = {
	signature?: PDFImage | null
	seal?: PDFImage | null
	/** Supreme Court of the Philippines seal. Drawn on the v9 notary card. */
	supremeCourtSeal?: PDFImage | null
}

/**
 * Erase one pending field, exactly.
 *
 * Opaque, not tinted: the box has to stop existing, not fade. Drawn at the
 * rect's own coordinates with no padding in any direction — see the note
 * above on why that matters.
 */
function whiteOut(page: PDFPage, rect: Rect) {
	page.drawRectangle({
		x: rect.x,
		y: rect.y,
		width: rect.width,
		height: rect.height,
		color: PAPER,
	})
}

/**
 * Replace characters the standard fonts cannot encode.
 *
 * Every string the overlay draws is user-supplied: an affiant's name, the
 * notary's display name, their business address, an eDST reference. pdf-lib
 * THROWS on a character WinAnsi has no code for, and a throw here is a Phase B
 * render failure — which keeps the PENDING record and its ENB number and makes
 * the document unnotarizable until somebody edits the offending name. A "?" in
 * one glyph position is a far better outcome than a jurat nobody can seal, and
 * it is what the appended renderer has always done (`fonts.clean`).
 *
 * Applied in the two draw helpers rather than at the call sites, so a value
 * added later cannot miss it.
 */
function encodable(text: string, font: PDFFont): string {
	return sanitizeWinAnsi(text, font)
}

/** Centre a single line inside a rect, vertically and horizontally. */
function drawCentred(
	page: PDFPage,
	raw: string,
	rect: Rect,
	font: PDFFont,
	size: number,
	color = VALUE_INK
) {
	if (!raw) return
	const text = encodable(raw, font)
	const width = font.widthOfTextAtSize(text, size)
	page.drawText(text, {
		x: rect.x + Math.max(0, (rect.width - width) / 2),
		y: rect.y + (rect.height - size) / 2 + size * 0.1,
		size,
		font,
		color,
	})
}

/** Left-align a line inside a rect, with the cell's own padding. */
function drawLeft(
	page: PDFPage,
	raw: string,
	rect: Rect,
	font: PDFFont,
	size: number,
	offsetFromTop: number
) {
	if (!raw) return
	page.drawText(encodable(raw, font), {
		x: rect.x + 2,
		y: rect.y + rect.height - offsetFromTop - size,
		size,
		font,
		color: VALUE_INK,
	})
}

/** A rule under a centred value, matching the sworn statement's typography. */
function underline(page: PDFPage, rect: Rect, raw: string, font: PDFFont, size: number) {
	if (!raw) return
	const text = encodable(raw, font)
	const width = font.widthOfTextAtSize(text, size)
	const x = rect.x + Math.max(0, (rect.width - width) / 2)
	const y = rect.y + (rect.height - size) / 2 + size * 0.1 - 1.6
	page.drawLine({
		start: { x, y },
		end: { x: x + width, y },
		thickness: 0.6,
		color: VALUE_INK,
	})
}

export type CertificateFonts = { regular: PDFFont; bold: PDFFont }

/**
 * The four faces a certificate is set in.
 *
 * {@link CertificateFonts} only ever carried two, which is the whole reason
 * the typography drifted: the overlay could draw a block in Helvetica while
 * the template drew it in Times and nothing could notice, because neither
 * side could name a typeface it did not hold. Both moments now take all four
 * and pick by {@link BlockStyle}.
 *
 * Optional so a caller that predates v5 — and every v1-v4 document does —
 * keeps working: with no serif pair, a serif style falls back to the regular
 * pair, which is exactly what those versions drew.
 */
export type CertificateFaces = CertificateFonts & {
	serifRegular?: PDFFont
	serifBold?: PDFFont
}

function faceFor(fonts: CertificateFaces, style: BlockStyle): PDFFont {
	if (style.serif) {
		const serif = style.bold ? fonts.serifBold : fonts.serifRegular
		if (serif) return serif
	}
	return style.bold ? fonts.bold : fonts.regular
}

/**
 * One styled line inside a box, left or centred as the style says.
 *
 * `offsetFromTop` keeps the stacking behaviour the previous helpers had: a
 * caller places the first line and then steps down by its own leading.
 */
function drawStyled(
	page: PDFPage,
	raw: string,
	rect: Rect,
	fonts: CertificateFaces,
	style: BlockStyle,
	offsetFromTop: number
) {
	if (!raw) return
	const font = faceFor(fonts, style)
	const text = encodable(raw, font)
	const width = font.widthOfTextAtSize(text, style.size)
	const x = style.align === "center" ? rect.x + Math.max(0, (rect.width - width) / 2) : rect.x + 2
	page.drawText(text, {
		x,
		y: rect.y + rect.height - offsetFromTop - style.size,
		size: style.size,
		font,
		color: VALUE_INK,
	})
}

/** Vertically centred in the box, for a value that owns its whole cell. */
function drawStyledCentred(
	page: PDFPage,
	raw: string,
	rect: Rect,
	fonts: CertificateFaces,
	style: BlockStyle
) {
	if (!raw) return
	const font = faceFor(fonts, style)
	const text = encodable(raw, font)
	const width = font.widthOfTextAtSize(text, style.size)
	const x = style.align === "center" ? rect.x + Math.max(0, (rect.width - width) / 2) : rect.x + 2
	page.drawText(text, {
		x,
		y: rect.y + (rect.height - style.size) / 2 + style.size * 0.1,
		size: style.size,
		font,
		color: VALUE_INK,
	})
}

/** Cap so a freak address cannot shove the seal card off the page. */
const DETAIL_WRAP_MAX_LINES = 4

/**
 * Stack NOTARY DETAILS rows top-down, wrapping each value at full type size
 * inside the value column (never under the labels, never shrunk).
 *
 * Long ENP business addresses used to either spill into the ENB column or get
 * shrunk to unreadability. Wrapping onto another line in the SAME column is
 * what the page is supposed to do; subsequent rows shift down to match.
 */
export function stackNotaryDetailRows(
	layout: CertificateLayout,
	values: string[],
	fonts: CertificateFaces
): Array<{ labelBaseline: number; valueRect: Rect; lines: string[] }> {
	const rows = layout.rects.notaryDetailRows
	if (rows.length === 0) return []
	const style = certificateStyle(layout.version)
	const font = faceFor(fonts, style.detailValue)
	const size = style.detailValue.size
	const leading = size + 2
	const first = rows[0]!
	const maxWidth = Math.max(0, first.width - 4)
	/** Extra depth from wraps above; single-line rows keep layout slot geometry. */
	let shift = 0
	const stacked: Array<{ labelBaseline: number; valueRect: Rect; lines: string[] }> = []

	for (let index = 0; index < rows.length; index++) {
		const base = rows[index]!
		const raw = encodable(values[index] ?? "", font)
		let lines = raw ? wrapText(raw, font, size, maxWidth) : [""]
		if (lines.length > DETAIL_WRAP_MAX_LINES) {
			lines = lines.slice(0, DETAIL_WRAP_MAX_LINES)
			const last = lines[DETAIL_WRAP_MAX_LINES - 1] ?? ""
			let end = last.length
			while (end > 0) {
				const candidate = `${last.slice(0, end)}...`
				if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
					lines[DETAIL_WRAP_MAX_LINES - 1] = candidate
					break
				}
				end -= 1
			}
		}
		const extraLines = Math.max(0, lines.length - 1)
		const height = base.height + extraLines * leading
		const y = base.y - shift - extraLines * leading
		stacked.push({
			labelBaseline: y + height - size - 1.5,
			valueRect: { x: first.x, y, width: first.width, height },
			lines,
		})
		shift += extraLines * leading
	}
	return stacked
}

function fitDetailLabel(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (maxWidth <= 0) return ""
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	let end = text.length
	while (end > 0) {
		const candidate = `${text.slice(0, end)}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
		end -= 1
	}
	return "..."
}

/** A rule under a centred value, at the style's own size. */
function underlineStyled(
	page: PDFPage,
	rect: Rect,
	raw: string,
	fonts: CertificateFaces,
	style: BlockStyle
) {
	if (!raw) return
	const font = faceFor(fonts, style)
	const text = encodable(raw, font)
	const width = font.widthOfTextAtSize(text, style.size)
	const x = rect.x + Math.max(0, (rect.width - width) / 2)
	const y = rect.y + (rect.height - style.size) / 2 + style.size * 0.1 - 1.6
	page.drawLine({
		start: { x, y },
		end: { x: x + width, y },
		thickness: 0.6,
		color: VALUE_INK,
	})
}

/** The comma that closes the date, immediately after the glyphs. */
function drawSwornDateComma(
	page: PDFPage,
	rect: Rect,
	raw: string,
	fonts: CertificateFaces,
	style: BlockStyle
): void {
	if (!raw) return
	const font = faceFor(fonts, style)
	const text = encodable(raw, font)
	if (!text) return
	const width = font.widthOfTextAtSize(text, style.size)
	const textRight = rect.x + Math.max(0, (rect.width + width) / 2)
	page.drawText(", ", {
		x: textRight + 1.2,
		y: rect.y + (rect.height - style.size) / 2 + style.size * 0.1,
		size: style.size,
		font,
		color: VALUE_INK,
	})
}

type ClauseRun = { text: string; font: PDFFont; underline: boolean }

/**
 * Break a clause paragraph into lines that fit `room` at `size`.
 *
 * A line may only break after a space, so "2026" and the comma after it stay
 * together even though they come from different segments.
 */
function wrapClauseParagraph(
	segments: ClauseSegment[],
	fonts: { regular: PDFFont; bold: PDFFont },
	size: number,
	room: number
): ClauseRun[][][] {
	const words: ClauseRun[][] = []
	let word: ClauseRun[] = []
	for (const segment of segments) {
		const font = segment.bold ? fonts.bold : fonts.regular
		const text = encodable(segment.text, font)
		for (const piece of text.split(/(?<= )/)) {
			if (!piece) continue
			word.push({ text: piece, font, underline: Boolean(segment.underline) })
			if (piece.endsWith(" ")) {
				words.push(word)
				word = []
			}
		}
	}
	if (word.length > 0) words.push(word)

	const widthOf = (runs: ClauseRun[], trimEnd: boolean) =>
		runs.reduce((sum, run, index) => {
			const text = trimEnd && index === runs.length - 1 ? run.text.trimEnd() : run.text
			return sum + run.font.widthOfTextAtSize(text, size)
		}, 0)

	const lines: ClauseRun[][][] = []
	let line: ClauseRun[][] = []
	for (const candidate of words) {
		const next = [...line, candidate]
		if (line.length > 0 && widthOf(next.flat(), true) > room) {
			lines.push(line)
			line = [candidate]
		} else {
			line = next
		}
	}
	if (line.length > 0) lines.push(line)
	return lines
}

/**
 * The whole clause body of a v7 certificate: wording, filled blanks, rules.
 *
 * v7 cannot resolve a single date slot the way v2-v6 do, because where the
 * date falls depends on the act's wording and on how long the date itself is.
 * So the act erases the whole body (`rects.swornDate` on a v7 layout) and this
 * redraws it, with the same function registration drew it with — the clause a
 * signer was shown and the clause that is sealed differ only in their blanks.
 *
 * Justified like the jurat sentence, last line of each paragraph ragged. If a
 * freak value wraps past the reserved lines the type steps down until it fits,
 * so nothing is ever drawn outside the rect the act erases.
 */
export function drawClauseBody(
	page: PDFPage,
	rect: Rect,
	clause: CertificateClauseKey,
	facts: ClauseFacts,
	fonts: CertificateFaces
): void {
	drawClauseParagraphs(page, rect, certificateClause(clause, facts).paragraphs, fonts)
}

/**
 * A v8 certificate's two clause sections: the opening above the signer table
 * (`rects.swornDate`) and the closing under it (`rects.clauseClosing`).
 *
 * Both carry the act's date, so both are erased and redrawn at the act, by
 * this one function at both moments, exactly as {@link drawClauseBody} does
 * for v7's single block.
 */
export function drawClauseSections(
	page: PDFPage,
	layout: CertificateLayout,
	clause: CertificateClauseKey,
	facts: ClauseFacts,
	fonts: CertificateFaces
): void {
	const { opening, closing } = certificateClauseSections(clause, facts)
	drawClauseParagraphs(page, layout.rects.swornDate, opening, fonts)
	if (layout.rects.clauseClosing && closing.length > 0) {
		drawClauseParagraphs(page, layout.rects.clauseClosing, closing, fonts)
	}
}

/**
 * Clause paragraphs set justified into `rect`, shrinking rather than
 * overflowing. The engine behind {@link drawClauseBody} and
 * {@link drawClauseSections}; v8's budget spreads v7's, so both set the same
 * type on the same leading.
 */
export function drawClauseParagraphs(
	page: PDFPage,
	rect: Rect,
	paragraphs: ClauseSegment[][],
	fonts: CertificateFaces
): void {
	const faces = {
		regular: fonts.serifRegular ?? fonts.regular,
		bold: fonts.serifBold ?? fonts.bold,
	}
	const budget = CERTIFICATE_V7

	let size: number = budget.clauseSize
	let leading: number = budget.clauseLeading
	let laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, rect.width))
	const heightOf = (lines: number) =>
		size + (lines - 1) * leading + (paragraphs.length - 1) * budget.clauseParagraphGap
	while (heightOf(laidOut.flat().length) > rect.height && size > 6) {
		size -= 0.5
		leading = size * (budget.clauseLeading / budget.clauseSize)
		laidOut = paragraphs.map(p => wrapClauseParagraph(p, faces, size, rect.width))
	}

	let baseline = rect.y + rect.height - size
	laidOut.forEach(lines => {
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
					if (text) page.drawText(text, { x, y: baseline, size, font: run.font, color: VALUE_INK })
					const width = run.font.widthOfTextAtSize(text, size)
					if (run.underline) {
						// The rule runs under the visible glyphs, and across the
						// space only when the blank continues after it.
						const nextRun = word[runIndex + 1] ?? words[wordIndex + 1]?.[0]
						const ruled = nextRun?.underline
							? width + (runIndex === word.length - 1 ? extra : 0)
							: run.font.widthOfTextAtSize(text.trimEnd(), size)
						page.drawLine({
							start: { x, y: baseline - 1.6 },
							end: { x: x + ruled, y: baseline - 1.6 },
							thickness: 0.6,
							color: VALUE_INK,
						})
					}
					x += width
				})
				x += extra
			})
			baseline -= leading
		})
		baseline -= budget.clauseParagraphGap
	})
}

/** Pad between the eDST rule and the first detail line's top. */
const EDST_DETAIL_TOP_PAD = 1

/**
 * The five eDST detail lines, stacked at the style's own tight leading.
 *
 * ## Why this is here and not in the template
 *
 * Because registration and the act both draw it, through
 * {@link drawCertificateActValues}, for exactly the reason the notary block and
 * every other act value are drawn by one function: the composed page prints the
 * uploader's DECLARATION and the sealed page prints the act's RECORD, and if
 * those were two renderers the block would visibly reflow the moment a document
 * was notarized.
 *
 * Empty strings are skipped by `drawStyled` and do NOT consume their line's
 * slot — the stack is positional, so a missing amount leaves a gap where the
 * amount goes rather than pulling the reference up onto the amount's baseline.
 * On a block whose five lines are only distinguishable by position, that is the
 * difference between "no amount was recorded" and "PHP 30.00 is the reference
 * number".
 */
function drawEdstDetails(
	page: PDFPage,
	rect: Rect,
	lines: string[],
	fonts: CertificateFaces,
	style: ReturnType<typeof certificateStyle>
) {
	lines.forEach((line, index) => {
		drawStyled(
			page,
			line,
			rect,
			fonts,
			style.edstDetail,
			EDST_DETAIL_TOP_PAD + index * style.edstDetailLeading
		)
	})
}

function rectsIntersect(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

/** `rect` with `cut` removed, as the largest remaining rectangles. */
function subtractRect(rect: Rect, cut: Rect): Rect[] {
	if (!rectsIntersect(rect, cut)) return [rect]
	const pieces: Rect[] = []
	const top = rect.y + rect.height
	const right = rect.x + rect.width
	const cutTop = cut.y + cut.height
	const cutRight = cut.x + cut.width
	if (top > cutTop) {
		pieces.push({ x: rect.x, y: cutTop, width: rect.width, height: top - cutTop })
	}
	if (rect.y < cut.y) {
		pieces.push({ x: rect.x, y: rect.y, width: rect.width, height: cut.y - rect.y })
	}
	const midY = Math.max(rect.y, cut.y)
	const midH = Math.min(top, cutTop) - midY
	if (midH > 0) {
		if (rect.x < cut.x) {
			pieces.push({ x: rect.x, y: midY, width: cut.x - rect.x, height: midH })
		}
		if (right > cutRight) {
			pieces.push({ x: cutRight, y: midY, width: right - cutRight, height: midH })
		}
	}
	return pieces.filter(piece => piece.width > 0.2 && piece.height > 0.2)
}

function clearOf(rect: Rect, obstacles: readonly Rect[]): Rect[] {
	let pieces = [rect]
	for (const obstacle of obstacles) {
		pieces = pieces.flatMap(piece => subtractRect(piece, obstacle))
	}
	return pieces
}

/**
 * Where the Supreme Court seal is painted, between the Rule I box and the
 * signature. Square assets fill the slot; a non-square asset is letterboxed
 * inside it. Null when the layout has no Rule I card or the gap is too small
 * to hold a mark.
 */
export function supremeCourtSealDrawRect(
	layout: CertificateLayout,
	image: { width: number; height: number } = { width: 1, height: 1 }
): Rect | null {
	const seal = layout.electronicSeal
	if (!seal || image.height <= 0) return null
	const signature = layout.rects.signature
	const gap = signature.x - (seal.x + seal.width)
	if (gap < 18) return null
	const size = Math.min(40, gap - 8)
	const slotX = seal.x + seal.width + (gap - size) / 2
	const slotY = seal.y + (seal.height - size) / 2
	const aspect = image.width / image.height
	const width = aspect >= 1 ? size : size * aspect
	const height = aspect >= 1 ? size / aspect : size
	return {
		x: slotX + (size - width) / 2,
		y: slotY + (size - height) / 2,
		width,
		height,
	}
}

/**
 * White rectangles the act paints for `layout`, with the Supreme Court seal
 * and the verification QR cut out.
 *
 * The notary-QR slot on a Rule I page overlaps the seal. Erasing that slot
 * whole punches the seal that composition already drew, and a later signature
 * erase must not cover the QR the act just painted. Single-line commission
 * rows match the layout slots; a wrapped address grows its own rect and is
 * clipped the same way at paint time.
 */
export function certificateWhiteOutPieces(layout: CertificateLayout): Rect[] {
	const requested: Rect[] = [
		layout.rects.enb,
		layout.rects.edst,
		...(layout.rects.edstDetails ? [layout.rects.edstDetails] : []),
		...layout.rects.signerRows.flatMap(row => [row.name, row.identity, row.issuance]),
		layout.rects.notarySeal,
		layout.rects.notaryIdentity,
		...(layout.rects.notaryDetailRows.length > 0
			? layout.rects.notaryDetailRows
			: [layout.rects.notaryDetails]),
		layout.rects.swornDate,
		...(layout.rects.clauseClosing ? [layout.rects.clauseClosing] : []),
		layout.rects.signedStamp,
		layout.rects.ipLocation,
		layout.rects.verifyQr,
		layout.rects.notaryQr,
		layout.rects.signature,
	]
	return requested.flatMap(rect => clearOf(rect, whiteOutObstacles(layout, rect)))
}

function whiteOutObstacles(layout: CertificateLayout, rect: Rect): Rect[] {
	const obstacles: Rect[] = []
	const seal = supremeCourtSealDrawRect(layout)
	if (seal) obstacles.push(seal)
	// The QR image is painted on top of its own white-out. The signature erase
	// is the one that follows that image, so it has to stay off the symbol.
	if (rect === layout.rects.signature) {
		obstacles.push(layout.rects.verifyQr)
		if (!layout.electronicSeal) obstacles.push(layout.rects.notaryQr)
	}
	return obstacles
}

/**
 * The act-title band. The origin of the centred title sits on this baseline.
 * The band stays below the container rule and above the clause sentence, so
 * stripping it does not take the sentence or the border with it.
 */
export function certificateTitleRect(layout: CertificateLayout): Rect {
	const style = certificateStyle(layout.version).juratTitle
	const baseline = layout.bounds.swornTop - CERTIFICATE_V2.swornTitleDrop
	return {
		x: layout.bounds.left,
		y: baseline - 3,
		width: layout.bounds.contentWidth,
		height: style.size + 6,
	}
}

function actTitle(layout: CertificateLayout, title: string | undefined): string {
	const override = title?.trim()
	if (override) return override
	if (!layout.clause) return "JURAT"
	const facts = { date: "", totalPages: 2, parcels: 1 }
	return (layout.rects.clauseClosing ? certificateClauseSections : certificateClause)(
		layout.clause,
		facts
	).title
}

function drawActTitle(
	page: PDFPage,
	layout: CertificateLayout,
	title: string,
	fonts: CertificateFaces
): void {
	const style = certificateStyle(layout.version).juratTitle
	const font = faceFor(fonts, style)
	const text = encodable(title, font)
	if (!text) return
	const width = font.widthOfTextAtSize(text, style.size)
	const boxWidth = layout.bounds.contentWidth
	page.drawText(text, {
		x: layout.bounds.left + Math.max(0, (boxWidth - width) / 2),
		y: layout.bounds.swornTop - CERTIFICATE_V2.swornTitleDrop,
		size: style.size,
		font,
		color: VALUE_INK,
	})
}

/**
 * Supreme Court seal in the v9 notary card, between the Rule I box and the
 * signature. The gap is whatever the layout left; the mark shrinks to stay
 * inside it so it cannot cross the signature slot or the commission table.
 */
function paintSupremeCourtSeal(page: PDFPage, layout: CertificateLayout, image: PDFImage): void {
	const slot = supremeCourtSealDrawRect(layout, image)
	if (!slot) return
	page.drawImage(image, slot)
}

function paintRuleISeal(
	page: PDFPage,
	layout: CertificateLayout,
	values: NotaryBlockValues & { verifyUrl?: string | null },
	fonts: CertificateFaces,
	courtSeal: PDFImage | null = null
): void {
	if (!layout.electronicSeal) return
	const font = fonts.serifRegular
	if (!font) {
		throw new Error("Rule I seal requires StandardFonts.TimesRoman")
	}
	// Capitals, matching the identity line this seal replaces. The QR keeps
	// the host's exact name via fullName.
	drawRuleIElectronicSeal(page, font, layout.electronicSeal, {
		fullName: values.notaryName,
		displayName: values.notaryName.toUpperCase(),
		rollNumber: rollNumberFromSealLines(values.notaryRollLines),
		verification: values.sealVerification ?? values.verifyUrl ?? "",
	})
	if (courtSeal) paintSupremeCourtSeal(page, layout, courtSeal)
}

/** The notary's own values, without the act's. All v3 knows at registration. */
export type NotaryBlockValues = Pick<
	ResolvedCertificateValues,
	"notaryName" | "notaryRollLines" | "notaryDetails"
> & {
	/**
	 * Verification URL encoded in the Rule I seal. The act's values already
	 * carry `verifyUrl`; registration passes this because it does not.
	 */
	sealVerification?: string
}

/**
 * Everything the ACT decides, as drawn into the page.
 *
 * Named for the act because that is where these values are authoritative. A v3
 * composition draws the same set from what it knows at registration — the
 * declared eDST, the reserved register entry, the composition date, the
 * uploader's geolocation, the affiants' names with no presented IDs — and the
 * act redraws every one of them.
 */
export type CertificateActValues = Pick<
	ResolvedCertificateValues,
	| "enbEntry"
	| "edstLabel"
	| "edstReference"
	| "edstDetails"
	| "swornDate"
	| "clauseFacts"
	| "signedStamp"
	| "ipLocation"
	| "signerRows"
> & { clauseOverride?: string }

/**
 * The register entry, eDST, sworn date, status lines and identity rows.
 *
 * ## Why this is exported, like the notary block beside it
 *
 * The same argument. Two moments draw these values — registration, from what
 * the uploader declared, and the act, from the frozen snapshot — and they have
 * to draw them IDENTICALLY, or the certificate visibly shifts when the
 * document is notarized. One function makes that a property of the code.
 *
 * Every empty string is skipped rather than drawn, which is what lets the same
 * call site cover both the full act and a composition that knows only some of
 * it: the blank (no notary context) path reserves no register entry, so its
 * `enbEntry` is `""` and the box simply stays empty.
 *
 * No white-outs here. {@link resolveCertificatePage} erases first and this
 * draws second, so the invariant that the painted rectangles are exactly the
 * layout's rects stays in one place.
 */
export function drawCertificateActValues(
	page: PDFPage,
	layout: CertificateLayout,
	values: CertificateActValues,
	fonts: CertificateFaces
): void {
	const style = certificateStyle(layout.version)

	drawStyledCentred(page, values.enbEntry, layout.rects.enb, fonts, style.enbValue)

	// The reference centres the eDST status in its own box; the legacy style
	// left-aligns it.
	if (style.edst.align === "center") {
		drawStyledCentred(page, values.edstLabel, layout.rects.edst, fonts, style.edst)
	} else {
		drawStyled(page, values.edstLabel, layout.rects.edst, fonts, style.edst, 8)
	}

	// Where the eDST reference goes depends on whether the layout reserved a
	// detail area, and the layout is the only thing that decides.
	//
	// v6 and later print the FIVE-LINE block under the rule, and the reference
	// is line two of it — so drawing `edstReference` as well would print the
	// number twice, once in the header slot and once in the block.
	//
	// v1-v5 have no detail area. Their reference is drawn inside the header
	// slot, 22pt down from its top, which on v5 lands it in the empty second
	// box beneath — exactly where those documents' sealed bytes have it.
	const detailsRect = layout.rects.edstDetails
	if (detailsRect) {
		drawEdstDetails(page, detailsRect, values.edstDetails, fonts, style)
	} else if (values.edstReference) {
		drawStyled(page, values.edstReference, layout.rects.edst, fonts, style.edstReference, 22)
	}

	layout.rects.signerRows.forEach((row, index) => {
		const resolved = values.signerRows[index] ?? null
		if (!resolved) return
		drawStyled(page, resolved.name, row.name, fonts, style.signerCell, 6)
		drawStyled(page, resolved.identity, row.identity, fonts, style.signerCell, 6)
		drawStyled(page, resolved.issuance, row.issuance, fonts, style.signerCell, 6)
	})

	// v7 sets the whole clause and v8 its two sections, whose blanks include
	// the date; v1-v6 print the jurat sentence as chrome and only the date into
	// its slot.
	if (layout.clause && values.clauseOverride) {
		drawClauseParagraphs(page, layout.rects.swornDate, [[{ text: values.clauseOverride }]], fonts)
	} else if (layout.clause) {
		const facts: ClauseFacts = {
			// No date yet reads as a blank to be filled, not a missing word.
			date: values.swornDate || "                              ",
			totalPages: values.clauseFacts?.totalPages ?? 2,
			parcels: values.clauseFacts?.parcels ?? 1,
		}
		if (layout.rects.clauseClosing) {
			drawClauseSections(page, layout, layout.clause, facts, fonts)
		} else {
			drawClauseBody(page, layout.rects.swornDate, layout.clause, facts, fonts)
		}
	} else {
		drawStyledCentred(page, values.swornDate, layout.rects.swornDate, fonts, style.swornDate)
		underlineStyled(page, layout.rects.swornDate, values.swornDate, fonts, style.swornDate)
		drawSwornDateComma(page, layout.rects.swornDate, values.swornDate, fonts, style.swornDate)
	}

	drawStyled(page, values.signedStamp, layout.rects.signedStamp, fonts, style.metaLine, 2)
	drawStyled(page, values.ipLocation, layout.rects.ipLocation, fonts, style.metaLine, 2)
}

/**
 * The notary's seal, identity lines and commission values — no white-outs.
 *
 * ## Why this is exported
 *
 * Two moments draw this block and they must draw it IDENTICALLY.
 *
 * At the act, {@link resolveCertificatePage} erases the three regions and
 * calls this with the frozen snapshot. At registration, a v3 composition calls
 * it with the initiator's profile, on blank paper, so the page a signer is
 * invited to already carries the real notary block.
 *
 * If those were two renderers, the composed page and the sealed page would
 * drift — a different baseline, a different size, a name centred in one and
 * left-aligned in the other — and the drift would show up as the certificate
 * visibly MOVING when the document was notarized. One function makes
 * "composition looks like the seal" a property of the code rather than a thing
 * two files happen to agree about.
 *
 * `seal` is already embedded on the page's document. Null leaves the slot
 * empty, which is the honest rendering of an unclaimed jurat at registration
 * and of a legacy degrade path at the act.
 */
export function drawNotaryBlockValues(
	page: PDFPage,
	layout: CertificateLayout,
	values: NotaryBlockValues & { verifyUrl?: string | null },
	fonts: CertificateFaces,
	seal: PDFImage | null,
	/**
	 * `paintLabels` draws the commission labels with the wrapped values so a
	 * long address and its label stay on the same row. `deferElectronicSeal`
	 * skips the Rule I card: the act erases the notary QR after this function
	 * returns and would punch a hole in a seal drawn now. Registration has no
	 * later erase, so it omits the flag.
	 */
	options: {
		paintLabels?: boolean
		deferElectronicSeal?: boolean
		/** Supreme Court seal, already embedded. Drawn with the v9 Rule I card. */
		courtSeal?: PDFImage | null
	} = {}
): void {
	const paintLabels = options.paintLabels === true
	const style = certificateStyle(layout.version)
	if (layout.electronicSeal) {
		if (!options.deferElectronicSeal) {
			paintRuleISeal(page, layout, values, fonts, options.courtSeal ?? null)
		}
	} else if (seal) {
		const slot = layout.rects.notarySeal
		// Fit inside the square slot without distorting the commission seal.
		const aspect = seal.width / seal.height
		const width = aspect >= 1 ? slot.width : slot.width * aspect
		const height = aspect >= 1 ? slot.height / aspect : slot.height
		page.drawImage(seal, {
			x: slot.x + (slot.width - width) / 2,
			y: slot.y + (slot.height - height) / 2,
			width,
			height,
		})
	}

	// The Rule I card already carries the name and roll. The older layouts
	// print them in the identity slot beside the commission seal.
	if (!layout.electronicSeal) {
		// Centred at the reference's 6.75pt, left-aligned at 9/8pt on v1-v4. The
		// centring is what fixed the user's reported overlap: a left-aligned block
		// two points larger started at the seal and ran under the QR.
		const nameLeading = style.notaryName.size + 2
		const lineLeading = style.notaryLine.size + 2
		drawStyled(
			page,
			values.notaryName.toUpperCase(),
			layout.rects.notaryIdentity,
			fonts,
			style.notaryName,
			2
		)
		values.notaryRollLines.forEach((line, index) => {
			drawStyled(
				page,
				line,
				layout.rects.notaryIdentity,
				fonts,
				style.notaryLine,
				2 + nameLeading + index * lineLeading
			)
		})
	}

	const detailRows = layout.rects.notaryDetailRows
	if (detailRows.length > 0) {
		const stacked = stackNotaryDetailRows(
			layout,
			values.notaryDetails.map(row => row.value),
			fonts
		)
		const valueFont = faceFor(fonts, style.detailValue)
		const labelFont = faceFor(fonts, style.detailLabel)
		const size = style.detailValue.size
		const labelSize = style.detailLabel.size
		const leading = size + 2
		const labelRoom = Math.max(0, detailRows[0]!.x - layout.bounds.left - 8)
		stacked.forEach((row, index) => {
			if (paintLabels) {
				const label = values.notaryDetails[index]?.label ?? CERTIFICATE_DETAIL_LABELS[index]
				if (label) {
					const stamped = fitDetailLabel(`${label}:`, labelFont, labelSize, labelRoom)
					if (stamped) {
						page.drawText(stamped, {
							x: layout.bounds.left + 6,
							y: row.labelBaseline,
							size: labelSize,
							font: labelFont,
							color: VALUE_INK,
						})
					}
				}
			}
			row.lines.forEach((line, lineIndex) => {
				if (!line) return
				page.drawText(line, {
					x: row.valueRect.x + 2,
					y: row.valueRect.y + row.valueRect.height - 1.5 - size - lineIndex * leading,
					size,
					font: valueFont,
					color: VALUE_INK,
				})
			})
		})
		return
	}
	values.notaryDetails.forEach((row, index) => {
		drawStyled(
			page,
			row.value,
			layout.rects.notaryDetails,
			fonts,
			style.detailValue,
			2 + index * 12
		)
	})
}

/**
 * Replace every pending field on the certificate page with its real value.
 *
 * Returns the rects it painted, so a caller — and the spec — can check that
 * exactly the layout's boxes were touched and nothing else.
 */
/**
 * Where the notary's ink sits inside the signature slot.
 *
 * Aspect-preserving — the embed is already cropped to the ink
 * (`trimSignaturePngToInk`), so stretching it to the slot would distort the
 * handwriting — and anchored to the BOTTOM of the slot, centred. The slot sits
 * directly above the "Digitally signed on …" line, and a signature belongs ON
 * that line the way a wet signature sits on a rule, not floating at the top
 * of its box with a void beneath. Pure, so the spec asserts geometry without
 * rendering.
 */
export function fitInkInSlot(
	image: { width: number; height: number },
	slot: Rect
): { x: number; y: number; width: number; height: number } {
	const scale = Math.min(slot.width / image.width, slot.height / image.height)
	const width = image.width * scale
	const height = image.height * scale
	return {
		x: slot.x + (slot.width - width) / 2,
		y: slot.y,
		width,
		height,
	}
}

export function resolveCertificatePage(
	page: PDFPage,
	values: ResolvedCertificateValues,
	fonts: CertificateFaces,
	images: ResolvedCertificateImages | null,
	layout: CertificateLayout = certificateLayout()
): Rect[] {
	if (layout.electronicSeal && values.notaryName.trim()) {
		assertRuleISealText({
			fullName: values.notaryName,
			rollNumber: rollNumberFromSealLines(values.notaryRollLines),
		})
	}
	// Every value the act replaces is previewed at placement. A white rectangle
	// leaves those operators in the stream, so a sealed page would still carry
	// the preview date, register number, identity, or eDST under the real one.
	// Blank the operands first. Runs outside the rects — the jurat's
	// surrounding sentence, and the ENB heading above the entry slot — stay.
	// The jurat date strip is a hair wider than the slot so the comma drawn
	// on the glyphs is removed with the date, and still stops short of the tail.
	const swornDateStrip = layout.clause
		? layout.rects.swornDate
		: { ...layout.rects.swornDate, width: layout.rects.swornDate.width + 2 }
	const replacesTitle = certificateIsPrefilled(layout.version)
	stripTextInPageRects(page, [
		...(replacesTitle ? [certificateTitleRect(layout)] : []),
		swornDateStrip,
		...(layout.rects.clauseClosing ? [layout.rects.clauseClosing] : []),
		layout.rects.signedStamp,
		layout.rects.ipLocation,
		layout.rects.enb,
		layout.rects.edst,
		...(layout.rects.edstDetails ? [layout.rects.edstDetails] : []),
		...layout.rects.signerRows.flatMap(row => [row.name, row.identity, row.issuance]),
	])
	const painted: Rect[] = []
	const erase = (rect: Rect) => {
		// The logical rect is what the layout owns. The paint stops at the
		// Supreme Court seal and, for the signature, at the QR just drawn.
		for (const piece of clearOf(rect, whiteOutObstacles(layout, rect))) {
			whiteOut(page, piece)
		}
		painted.push(rect)
	}

	// --- the ENB entry, eDST and the identity rows ------------------------
	erase(layout.rects.enb)
	erase(layout.rects.edst)
	// v6 and later only. A version that reserved no detail area has nothing
	// here to erase, and erasing a region its composition never reserved would
	// white out part of the eDST box on bytes that are already sealed. The
	// layout is the only thing that decides — see `rects.edstDetails`.
	if (layout.rects.edstDetails) erase(layout.rects.edstDetails)
	layout.rects.signerRows.forEach(row => {
		// Every cell is erased whether or not there is a signer: an unused
		// reserved row must come out blank, not still advertising itself.
		erase(row.name)
		erase(row.identity)
		erase(row.issuance)
	})

	// --- the notary's own block -------------------------------------------
	//
	// Erased unconditionally, and then redrawn from the SNAPSHOT — even on a v3
	// page where registration already printed the same values. That is not
	// redundant work: the printed values came from the profile as it stood at
	// upload, and the sealed certificate has to agree with `notary_snapshot`,
	// which is frozen at the act. A notary who renewed their PTR in between
	// would otherwise hold a document whose printed details contradict the
	// sealed record of the same act.
	erase(layout.rects.notarySeal)
	erase(layout.rects.notaryIdentity)
	// The commission values. v1 reserved the whole column as ONE box, so its
	// nine values are drawn as nine lines inside a single white-out; v2 and v3
	// give each label its own slot on its own baseline, so each is erased and
	// written on its own. Which of the two happens is decided by the layout,
	// never here — see `certificateRects`, whose answer the spec compares the
	// painted rectangles against.
	const detailRows = layout.rects.notaryDetailRows
	if (detailRows.length > 0) {
		// Prefer per-row stacked rects: single-line values match the layout
		// slots `certificateRects` enumerates; wraps grow those slots only.
		const stacked = stackNotaryDetailRows(
			layout,
			values.notaryDetails.map(row => row.value),
			fonts
		)
		stacked.forEach(row => erase(row.valueRect))
	} else {
		erase(layout.rects.notaryDetails)
	}

	drawNotaryBlockValues(page, layout, values, fonts, images?.seal ?? null, {
		deferElectronicSeal: true,
		courtSeal: images?.supremeCourtSeal ?? null,
	})

	erase(layout.rects.swornDate)
	// v8 only: the closing under the signer table carries the act's date too.
	// Earlier versions reserved no such region and carry no rect.
	if (layout.rects.clauseClosing) erase(layout.rects.clauseClosing)
	erase(layout.rects.signedStamp)
	erase(layout.rects.ipLocation)

	// Every value the act decides, drawn by the one function composition also
	// draws them with — see {@link drawCertificateActValues}. The title is
	// chrome at composition and an act value here, so a seal can replace
	// JURAT with the act that was actually taken.
	if (replacesTitle) drawActTitle(page, layout, actTitle(layout, values.title), fonts)
	drawCertificateActValues(page, layout, values, fonts)

	// --- the deep-link QR symbols -----------------------------------------
	// Erased either way. A code only exists once the act has happened, so the
	// composed page carries a placeholder box that must not survive under a
	// real symbol — a half-erased QR is a QR that scans to the wrong place.
	erase(layout.rects.verifyQr)
	erase(layout.rects.notaryQr)
	if (values.verifyUrl) {
		drawQrCode(page, values.verifyUrl, {
			x: layout.rects.verifyQr.x,
			y: layout.rects.verifyQr.y,
			size: layout.rects.verifyQr.width,
		})
		// v9's notary QR is the one inside the Rule I seal, drawn below.
		if (!layout.electronicSeal) {
			drawQrCode(page, values.verifyUrl, {
				x: layout.rects.notaryQr.x,
				y: layout.rects.notaryQr.y,
				size: layout.rects.notaryQr.width,
			})
		}
	}
	if (layout.electronicSeal) {
		paintRuleISeal(page, layout, values, fonts, images?.supremeCourtSeal ?? null)
	}

	// --- the notary's ink -------------------------------------------------
	// Last, because it is the one that makes the certificate an executed
	// document; and like every other value it lands in the slot the layout
	// owns, not wherever a field happens to have been dragged.
	erase(layout.rects.signature)
	if (images?.signature) {
		page.drawImage(images.signature, fitInkInSlot(images.signature, layout.rects.signature))
	}

	return painted
}
