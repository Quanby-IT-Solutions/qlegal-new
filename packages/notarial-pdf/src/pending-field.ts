import { rgb, setCharacterSpacing, type PDFFont, type PDFPage } from "pdf-lib"

import type { Rect } from "./certificate-layout.js"

/**
 * The pending-field visual language, in one place.
 *
 * Shared by the two surfaces that draw unfilled values — the read-only
 * notarial PREVIEW of a legacy document, and the certificate TEMPLATE that is
 * composed into a document at registration. They must look identical: a user
 * who learns what a dashed blue box means on one must not meet a different
 * convention on the other.
 *
 * It is also what the notarization-time overlay erases. `resolve-certificate`
 * whites out the same rects these are drawn into, which only works while
 * there is exactly one function deciding what a pending field looks like and
 * how big it is.
 */

/**
 * The field-placement editor's blue (#3B82F6) and its tint.
 *
 * Borrowed on purpose: whoever plotted the signature fields has already
 * learned that this blue dashed box means "something goes here". The tint is
 * strong enough to survive a greyscale print as a visibly filled field.
 */
export const PENDING_INK = rgb(0.23, 0.51, 0.96)
export const PENDING_FILL = rgb(0.9, 0.94, 1)
/** Captions and pending status lines: the same hue, quieter. */
export const PENDING_CAPTION_INK = rgb(0.42, 0.52, 0.69)

/**
 * Sized to read as a field at print density rather than as a hairline: a
 * 1.4pt dashed border with a 3.5/2.5 dash is still unmistakably dashed on
 * paper, where a 0.7pt version looks like a table rule.
 */
const PENDING_RADIUS = 3
const PENDING_BORDER_WIDTH = 1.4
const PENDING_DASH = [3.5, 2.5]
const PENDING_PAD = 4
const PENDING_LABEL_SIZE = 6.5
const PENDING_LABEL_MIN_SIZE = 4.5
const PENDING_LABEL_TRACKING = 0.6
const PENDING_LABEL_GAP = 3
const PENDING_CAPTION_SIZE = 5
const PENDING_CAPTION_LEADING = 6

/**
 * The compact variant's own border and type.
 *
 * Slimmer on every axis, because the slots it goes into are 10-16pt tall: the
 * stacked variant's 1.4pt border and 3pt radius turn a 10pt slot into a blue
 * lozenge with no room for type, which is how v1's certificate came out as a
 * wall of boxes. At 0.8pt with a 2/1.8 dash it still reads as dashed at print
 * density while leaving the text the slot.
 */
const COMPACT_RADIUS = 2
const COMPACT_BORDER_WIDTH = 0.8
const COMPACT_DASH = [2, 1.8]
const COMPACT_PAD = 3
const COMPACT_SIZE = 5.5
const COMPACT_MIN_SIZE = 4

/**
 * How much of the pending language a slot has room for.
 *
 * `stacked` is the original: a tracked uppercase LABEL over a wrapped CAPTION,
 * for a slot with real height — the seal mark, a QR mark, the ink signature.
 *
 * `compact` is one line in a slim slot. It draws the CAPTION and not the
 * label, which is the right half to keep: every compact slot in the v2
 * certificate sits beside static chrome that already names the value — the
 * table's column header, the commission row's printed label, the ENB box's
 * own heading, the sworn sentence itself. What that chrome cannot say is WHO
 * fills the slot and WHEN, and that distinction is the point of the caption:
 * a signer's ID cells fill at SIGNING, by them; everything else fills at
 * NOTARIZATION, by the notary. A slot with no caption falls back to the label,
 * so the variant is never silent.
 */
export type PendingFieldVariant = "stacked" | "compact"

/**
 * A rect shrunk by half a stroke width, so the border lands strictly inside.
 *
 * PDF strokes straddle the path: a 1.4pt border drawn ON the slot's edge puts
 * 0.7pt of ink OUTSIDE it. The overlay's white-out covers exactly the layout's
 * rect — that equality is the invariant the whole design rests on — so an
 * outside half-stroke survives notarization as a dashed blue hairline around
 * every resolved value. Drawing the border inset by half its width costs
 * nothing visually and makes the erase complete.
 */
function strokeInset(slot: Rect, borderWidth: number): Rect {
	const inset = borderWidth / 2
	return {
		x: slot.x + inset,
		y: slot.y + inset,
		width: Math.max(0, slot.width - borderWidth),
		height: Math.max(0, slot.height - borderWidth),
	}
}

/** One pending value: WHAT appears here, and after WHICH action. */
export type PendingFieldText = { label: string; caption: string }

/** The fonts a pending field needs. A superset is fine. */
export type PendingFieldFonts = {
	helvetica: PDFFont
	helveticaBold: PDFFont
	clean: (value: string) => string
}

/**
 * A box that says "a value lands here, and this is what fills it".
 *
 * The one pending-field renderer, deliberately modelled on how the
 * field-placement editor draws a plotted signature field: a thick dashed
 * border in the editor's blue over a light blue tint. A reader who has seen
 * the editor already knows what this means, and a reader who has not can read
 * it off the box — the LABEL names what appears, the CAPTION names the action
 * that puts it there. Those two questions are the whole job.
 *
 * Every pending value in a preview goes through here, so the language cannot
 * drift between the ENB cell, the signature slot and a signer's ID cells. It
 * paints inside the rect it is handed and nothing outside it, which is what
 * lets it drop into a real cell's geometry without disturbing the layout.
 *
 * Degrades by dropping the caption, then shrinking the label, rather than
 * overflowing: some of these cells are only 18pt tall.
 */
export function drawPendingField(
	page: PDFPage,
	fonts: PendingFieldFonts,
	slot: Rect,
	content: { label: string; caption: string },
	variant: PendingFieldVariant = "stacked"
) {
	if (variant === "compact") {
		drawCompactPendingField(page, fonts, slot, content)
		return
	}

	const border = strokeInset(slot, PENDING_BORDER_WIDTH)
	page.drawSvgPath(roundedRectPath(border.width, border.height, PENDING_RADIUS), {
		// drawSvgPath anchors at the TOP-left and grows downward, so the origin
		// is the slot's top edge.
		x: border.x,
		y: border.y + border.height,
		color: PENDING_FILL,
		borderColor: PENDING_INK,
		borderWidth: PENDING_BORDER_WIDTH,
		borderDashArray: PENDING_DASH,
	})

	const inner = slot.width - PENDING_PAD * 2
	if (inner <= 0) return

	// Uppercase and tracked, like the editor's field label.
	const label = fonts.clean(content.label.toUpperCase())
	let labelSize = PENDING_LABEL_SIZE
	while (
		labelSize > PENDING_LABEL_MIN_SIZE &&
		trackedWidth(label, fonts.helveticaBold, labelSize) > inner
	) {
		labelSize -= 0.25
	}

	const caption = fonts.clean(content.caption)
	const captionLines = caption
		? wrapText(caption, fonts.helvetica, PENDING_CAPTION_SIZE, inner)
		: []

	// The caption is the first thing to go when the cell is short: the label
	// alone still answers "what", which is the half a reader cannot infer.
	const captionBlock = captionLines.length * PENDING_CAPTION_LEADING
	const withCaption = labelSize + PENDING_LABEL_GAP + captionBlock
	const showCaption = captionLines.length > 0 && withCaption <= slot.height - 4
	const blockHeight = showCaption ? withCaption : labelSize

	let y = slot.y + (slot.height + blockHeight) / 2 - labelSize
	drawTrackedText(page, label, {
		x: slot.x + (slot.width - trackedWidth(label, fonts.helveticaBold, labelSize)) / 2,
		y,
		size: labelSize,
		font: fonts.helveticaBold,
		color: PENDING_INK,
	})

	if (!showCaption) return

	y -= PENDING_LABEL_GAP
	for (const line of captionLines) {
		y -= PENDING_CAPTION_SIZE
		const width = fonts.helvetica.widthOfTextAtSize(line, PENDING_CAPTION_SIZE)
		page.drawText(line, {
			x: slot.x + (slot.width - width) / 2,
			y,
			size: PENDING_CAPTION_SIZE,
			font: fonts.helvetica,
			color: PENDING_CAPTION_INK,
		})
		y -= PENDING_CAPTION_LEADING - PENDING_CAPTION_SIZE
	}
}

/**
 * One line of pending language in a slim slot.
 *
 * Deliberately NOT a parameterised version of the stacked renderer. The two
 * differ in what they can say, not only in how big they are: this one has room
 * for exactly one string and chooses the caption, while that one has room for
 * the pair and draws both. Folding them into one function with four size
 * constants threaded through would hide that choice, which is the only
 * interesting thing about either of them.
 *
 * Shrinks the type rather than clipping it, and falls back to the label when
 * there is no caption. Both still land strictly inside the slot, which is what
 * lets the overlay's white-out erase the whole thing by painting the rect.
 */
function drawCompactPendingField(
	page: PDFPage,
	fonts: PendingFieldFonts,
	slot: Rect,
	content: { label: string; caption: string }
) {
	const border = strokeInset(slot, COMPACT_BORDER_WIDTH)
	page.drawSvgPath(roundedRectPath(border.width, border.height, COMPACT_RADIUS), {
		x: border.x,
		y: border.y + border.height,
		color: PENDING_FILL,
		borderColor: PENDING_INK,
		borderWidth: COMPACT_BORDER_WIDTH,
		borderDashArray: COMPACT_DASH,
	})

	const inner = slot.width - COMPACT_PAD * 2
	if (inner <= 0) return

	const text = fonts.clean(content.caption || content.label)
	if (!text) return

	let size = Math.min(COMPACT_SIZE, slot.height - 3)
	while (size > COMPACT_MIN_SIZE && fonts.helvetica.widthOfTextAtSize(text, size) > inner) {
		size -= 0.25
	}

	page.drawText(text, {
		x:
			slot.x +
			Math.max(COMPACT_PAD, (slot.width - fonts.helvetica.widthOfTextAtSize(text, size)) / 2),
		// Optically centred: a baseline at the arithmetic centre sits low,
		// because the glyphs grow upward from it.
		y: slot.y + (slot.height - size) / 2 + size * 0.22,
		size,
		font: fonts.helvetica,
		color: PENDING_CAPTION_INK,
	})
}

/**
 * Letter-spaced text, via the PDF text-state operator.
 *
 * `drawText` has no character-spacing option, but `Tc` is a text-state
 * parameter, so setting it around the call tracks the run and then restores
 * the default for everything after.
 *
 * Drawing glyph-by-glyph would look identical on the page and was the obvious
 * alternative — but it emits one show-operator per character, which makes the
 * label unreadable to anything that recovers text from the content stream:
 * extractors, the spec's assertions, and a reader's copy-paste. One `Tj` with
 * `Tc` keeps the label a word.
 */
function drawTrackedText(
	page: PDFPage,
	text: string,
	options: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb> }
) {
	page.pushOperators(setCharacterSpacing(PENDING_LABEL_TRACKING))
	page.drawText(text, {
		x: options.x,
		y: options.y,
		size: options.size,
		font: options.font,
		color: options.color,
	})
	page.pushOperators(setCharacterSpacing(0))
}

/** Width of tracked text: one tracking gap between each pair of glyphs. */
function trackedWidth(text: string, font: PDFFont, size: number): number {
	return font.widthOfTextAtSize(text, size) + Math.max(0, text.length - 1) * PENDING_LABEL_TRACKING
}

/**
 * A rounded rectangle as an SVG path, from its top-left corner downward.
 *
 * pdf-lib has no corner radius on `drawRectangle`, and `drawSvgPath` reads
 * SVG's y-down convention — hence the downward sweep flags and the top-edge
 * origin at the call site.
 */
export function roundedRectPath(width: number, height: number, radius: number): string {
	const r = Math.max(0, Math.min(radius, width / 2, height / 2))
	return [
		`M ${r} 0`,
		`H ${width - r}`,
		`A ${r} ${r} 0 0 1 ${width} ${r}`,
		`V ${height - r}`,
		`A ${r} ${r} 0 0 1 ${width - r} ${height}`,
		`H ${r}`,
		`A ${r} ${r} 0 0 1 0 ${height - r}`,
		`V ${r}`,
		`A ${r} ${r} 0 0 1 ${r} 0`,
		"Z",
	].join(" ")
}

/**
 * Greedy word wrap. A local copy rather than an import from `render-jurat`:
 * that module imports this one, and the function is six lines.
 */
function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const lines: string[] = []
	let current = ""
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const next = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next
		else {
			if (current) lines.push(current)
			current = word
		}
	}
	if (current) lines.push(current)
	return lines
}
