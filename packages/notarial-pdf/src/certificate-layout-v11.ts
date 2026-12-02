import type { CertificateClauseKey } from "@repo/qsign-contracts/jurat-layout"

import type { CertificateLayout, Rect } from "./certificate-layout.js"
import { CertificateLayoutOverflowError } from "./errors.js"
import { A4_PAGE_HEIGHT } from "./frame-geometry.js"

/**
 * v11 — the certificate page measured from the owner's reference.
 *
 * ## Source of every number
 *
 * `owner-reference.pdf` page 2 (595 x 841, produced by a browser print), read
 * with pdfplumber (rects, lines, images, chars with their text matrices) and
 * with a pikepdf walk of the content stream (path operators, clips, fills).
 * Nothing here was taken from a render or measured by eye. The reference is
 * drawn in a y-flipped space (`1 0 0 -1 0 841 cm`), so its numbers are
 * measured from the TOP edge. They are kept that way, as `t…` (top origin),
 * and converted once by {@link yOf}.
 *
 * ## The 841 vs 842 point
 *
 * The reference page is 841 pt tall. Every certificate page this package has
 * ever produced is {@link A4_PAGE_HEIGHT} = 842, and the stored notary field,
 * the plot editor and the frame all convert with that height, so v11 keeps
 * 842 and anchors the BODY to the top edge, as the reference's own flow is.
 * The footer (rule, "Page N of N", the SC box) is anchored to the bottom edge
 * by the frame, as the reference's footer is. The only visible effect is a 1 pt
 * difference in how far the body sits from the bottom footer.
 *
 * ## Borders
 *
 * The browser draws every border as an even-odd fill of an outer and an inner
 * rectangle, 0.75 pt wide (`BORDER`). Shared cell borders are drawn once per
 * cell, 0.75 pt wide, overlapping by one border width. v11 draws the same
 * shapes, and every overlay rect stops at a border's INNER edge, so the act's
 * white-outs can never nick one.
 *
 * ## What the table pins (top-origin pt)
 *
 * Boxes (outer edges, border 0.75):
 *   A  JURAT                    x 25.512–569.766  t  73.699–179.484
 *   B  signers + notary         x 25.512–569.766  t 190.824–349.051   (1 signer)
 *   C  commission details       x 25.512–298.199  t 360.391–541.277   (1 signer)
 *   ENB                         x 306.703–569.012 t 372.855–419.953   (1 signer)
 *   eDST                        x 307.453–437.109 t 432.039–528.062   (1 signer)
 *   eDST header rule            x 308.203–436.359 t 453.129–453.879
 *
 * Signer table (x 43.270–552.008; columns' left borders 43.270, 215.984,
 * 388.699, 551.258): header row t 208.582–232.699 (fill 0.949 grey over the
 * cells' inner areas, t 208.957–232.320), body rows 22.852 apart from
 * t 231.949, the first ending t 255.551.
 *
 * Notary card (x 43.270–552.008, t 266.891–331.297, divider border at
 * x 297.262): seal image x 50.438–91.458 / QR image x 249.824–290.844, both
 * t 277.309–318.329 (41.020 square); the signature image is 90 x 45 at
 * x 375, t 266–311.
 *
 * Verification QR x 466.586–540.285, t 450.906–524.605 (73.699 square).
 *
 * Text (Times = NimbusRoman, Helvetica = NimbusSans; baselines are t):
 *   JURAT                       Times-Bold 12.75  centred on the box   t 97.24
 *   clause                      Times 11.25 (bold lead/date), x 43.27–552.01,
 *                               baselines t 122.93, 139.32, 155.63 (16.35 apart)
 *   table header                Times-Bold 7.5 centred in the cell     t 221.96
 *   table body                  Times 8.03, x = cell left + 6.42       t 245.22
 *   notary name                 Times-Bold 6.75, centred x 170.64      t 287.12
 *   roll / title / republic     Times 6.75 centred x 170.64   t 295.94 304.71 313.49
 *   signed-on / IP lines        Times 8.03 centred x 424.63   t 316.39, 324.41
 *   commission labels           Times 7.5 grey 0.435294, x 31.93; values black
 *                               x 135.87; baselines t 386.11 + 13.169 k, k 0..8
 *   ENB heading                 Times-Bold 9 centred 437.86            t 385.36
 *   ENB caption                 Helvetica 6.75 grey 0.435294 centred   t 396.03
 *   ENB value                   Times-Bold 12.84 centred 437.48        t 409.37
 *   eDST label                  Times-Bold 9 centred 375.10            t 444.54
 *   eDST lines                  Times-Bold 6.75, x 314.44, t 464.68 + 7.8825 k
 *   verification label          Helvetica-Bold 6.75 centred 503.44     t 443.48
 *
 * ## Every act, one layout (the growth rule)
 *
 * v11 is the layout of EVERY act. The reference is a jurat, so the jurat is the
 * geometry's base case, and each other act keeps its own template content in
 * it: its title, its wording and its act-specific rows. Only the layout is
 * shared. The wording comes from `certificateClauseSections`, split around the
 * signer table exactly as v8-v10 print it: the OPENING above the table (box A,
 * under the title) and the CLOSING under the table (inside box B, above the
 * notary card). The jurat has no closing.
 *
 * Boxes grow, and everything below a grown box moves down with it, by three
 * additive shifts (all `0` for the reference jurat with one signer):
 *
 *   top      Box A holds {@link OPENING_LINES_IN_REFERENCE} lines of clause
 *            at the reference's leading. Each reserved line past that adds one
 *            leading. Moves box B and the table (and so everything under them).
 *   rows     {@link ROW_PITCH} per signer past the first. Moves what is under
 *            the table: the closing, the notary card, box C, ENB, eDST, the QR.
 *   closing  The closing text's own height, see {@link closingGrowth}. Moves
 *            the notary card and what is under it.
 *
 * The closing is set in the reference's own type (11.25 pt on 16.35 leading,
 * {@link CLOSING_PARAGRAPH_GAP} between paragraphs), its first baseline
 * {@link CLOSING_FIRST_BASELINE} under the table's bottom edge and its last
 * {@link CLOSING_BOTTOM_PAD} above the card's top edge. The lines each act
 * reserves ({@link CERTIFICATE_V11_CLAUSE_LINES}) are measured at that type in
 * the card's width with deliberately long facts (seventy-seven pages and
 * parcels, "23rd day of September, 2026"); `certificate-layout-v11.spec.ts`
 * re-measures them with the real font. A freak value that wraps past its
 * reservation shrinks the type (never overflows the rect), as in v8-v10.
 *
 * Nothing may reach the footer: the box floor is held at or above
 * {@link BODY_LIMIT_T} (the footer rule is at t 788/789) for every act at the
 * full signer capacity. The spec asserts it for every act and signer count.
 *
 * Measured result (top-origin pt; box B and box C bottoms, 1 signer, and C at
 * the full 6-signer capacity; "closing" is the shift under the closing text):
 *
 *   act                     opening  closing   closing  B bottom  C bottom 1 / 6
 *                           lines    lines     shift
 *   JURAT                   3        -         0        349.05    541.28 / 655.54
 *   ACKNOWLEDGMENT          3        3 + 2     92.06    441.11    633.34 / 747.60
 *   ACKNOWLEDGMENT_LAND     3        4 + 2     108.41   457.46    649.69 / 763.95
 *   OATH_AFFIRMATION        3        3 + 2     92.06    441.11    633.34 / 747.60
 *   SIGNATURE_WITNESSING    3        2 + 2     75.71    424.76    616.99 / 731.25
 *   COPY_CERTIFICATION      4        2         35.01    384.06    576.29 / 690.55
 *
 * (Box A does not grow for any act today: every opening is at most four lines.)
 */

export const CERTIFICATE_V11_VERSION = 11

/** Border weight of every box and cell rule in the reference. */
export const BORDER = 0.75

/** Distance between two body rows' top borders. */
export const ROW_PITCH = 22.852

/** Reference body-row count. More signers extend box B and move what is below. */
export const REFERENCE_SIGNER_ROWS = 1

/** Lines of clause box A holds at the reference's leading (baselines t 122.93 ... 171.98). */
export const OPENING_LINES_IN_REFERENCE = 4

/** Gap between two clause paragraphs, added to the leading, in pt. */
export const CLAUSE_PARAGRAPH_GAP = 8

/** Table bottom edge to the closing's first baseline. */
export const CLOSING_FIRST_BASELINE = 18

/** The closing's last baseline to the notary card's top edge. */
export const CLOSING_BOTTOM_PAD = 12

/** The reference's gap from the table's bottom edge to the card's top edge. */
export const CARD_GAP = 11.34

/**
 * The lowest the body may reach, top origin. The footer rule is at t 788 (the
 * reference) / 789 (ours, 842 tall) and the page frame stamps from there.
 */
export const BODY_LIMIT_T = 780

/**
 * Lines each act reserves, per paragraph, at v11's clause type (11.25 pt) in a
 * 508.74 pt column, for the act's longest realistic facts. The jurat's opening
 * is the reference's own three lines.
 */
export const CERTIFICATE_V11_CLAUSE_LINES = {
	JURAT: { opening: [3], closing: [] },
	ACKNOWLEDGMENT: { opening: [3], closing: [3, 2] },
	ACKNOWLEDGMENT_LAND: { opening: [3], closing: [4, 2] },
	OATH_AFFIRMATION: { opening: [3], closing: [3, 2] },
	SIGNATURE_WITNESSING: { opening: [3], closing: [2, 2] },
	COPY_CERTIFICATION: { opening: [4], closing: [2] },
} as const satisfies Record<
	CertificateClauseKey,
	{ opening: readonly number[]; closing: readonly number[] }
>

/** Lines reserved per paragraph, for the opening and the closing. */
export type ClauseLines = { opening: readonly number[]; closing: readonly number[] }

/** Height from the first baseline to the last of a section, in pt. */
function sectionSpan(paragraphs: readonly number[], leading: number): number {
	const lines = paragraphs.reduce((sum, count) => sum + count, 0)
	if (lines === 0) return 0
	return (lines - 1) * leading + (paragraphs.length - 1) * CLAUSE_PARAGRAPH_GAP
}

/** Rows the commission box holds, one per label in `CERTIFICATE_DETAIL_LABELS`. */
export const DETAIL_ROW_COUNT = 9

/** pdf y of a top-origin coordinate on this package's A4 page. */
export const yOf = (t: number): number => A4_PAGE_HEIGHT - t

/** A rect from top-origin extents. */
export const rectT = (x0: number, t0: number, x1: number, t1: number): Rect => ({
	x: x0,
	y: yOf(t1),
	width: x1 - x0,
	height: t1 - t0,
})

const BOX_LEFT = 25.512
const BOX_RIGHT = 569.766

export const CERTIFICATE_V11 = {
	pageCenterX: 297.639,
	border: BORDER,
	/** Header cells' fill, 0.949 grey. */
	headerFill: 0.949,
	boxLeft: BOX_LEFT,
	boxRight: BOX_RIGHT,

	// --- A: the clause -----------------------------------------------------
	a: { t0: 73.699, t1: 179.484 },
	title: { size: 12.75, baselineT: 97.24 },
	clause: {
		size: 11.25,
		leading: 16.35,
		x0: 43.27,
		x1: 552.008,
		firstBaselineT: 122.93,
		/** Four lines fit above the box floor (last baseline t 171.98, 0.02 pt of slack so a full fourth line never trips the shrink on float noise). */
		bottomT: 172,
		/** The reference's second line is 1.38 pt wider than its justified width. */
		wrapTolerance: 2,
		underlineOffset: 1.15,
		underlineThickness: 0.62,
	},

	// --- B: signers and notary ---------------------------------------------
	b: { t0: 190.824, t1: 349.051 },
	table: {
		x0: 43.27,
		x1: 552.008,
		/** Left edges of the four vertical borders. */
		columnEdges: [43.27, 215.984, 388.699, 551.258],
		headerT0: 208.582,
		/** Top edge of the border between the header and the first body row. */
		headerRuleT: 231.949,
		headerFillT0: 208.957,
		headerFillT1: 232.32,
		headerBaselineT: 221.96,
		headerSize: 7.5,
		bodyBaselineT: 245.22,
		bodySize: 8.03,
		/** Text x = the cell's left border edge + this. */
		bodyPadX: 6.42,
		/** First row's bottom edge; later rows add {@link ROW_PITCH}. */
		firstRowBottomT: 255.551,
	},
	card: {
		x0: 43.27,
		x1: 552.008,
		t0: 266.891,
		t1: 331.297,
		dividerX: 297.262,
		sealT0: 277.309,
		sealSize: 41.02,
		sealX: 50.438,
		qrX: 249.824,
		identityCenterX: 170.64,
		nameBaselineT: 287.12,
		lineBaselinesT: [295.94, 304.71, 313.49],
		nameSize: 6.75,
		lineSize: 6.75,
		/** Signature image in the reference: 90 x 45 at (375, t 266). */
		signatureX: 375,
		signatureWidth: 90,
		metaCenterX: 424.635,
		metaSize: 8.03,
		signedBaselineT: 316.39,
		ipBaselineT: 324.41,
	},

	// --- C: commission details ---------------------------------------------
	c: { t0: 360.391, t1: 541.277, x1: 298.199 },
	details: {
		labelX: 31.93,
		valueX: 135.87,
		size: 7.5,
		firstBaselineT: 386.11,
		pitch: 13.169,
		labelGray: 0.435294,
		/** Row rect: from 9.0 above the baseline (drawStyled's offset) to 2.2 below. */
		above: 9.0,
		below: 2.2,
	},

	// --- the right column ----------------------------------------------------
	enb: {
		x0: 306.703,
		x1: 569.012,
		t0: 372.855,
		t1: 419.953,
		centerX: 437.859,
		headingSize: 9,
		headingBaselineT: 385.36,
		captionSize: 6.75,
		captionBaselineT: 396.03,
		captionGray: 0.435294,
		valueSize: 12.84,
		valueBaselineT: 409.37,
		/** The value is centred here, 0.38 pt left of the box centre. */
		valueCenterX: 437.48,
	},
	edst: {
		x0: 307.453,
		x1: 437.109,
		t0: 432.039,
		t1: 528.062,
		ruleT0: 453.129,
		ruleT1: 453.879,
		labelSize: 9,
		labelBaselineT: 444.54,
		/** The label is centred here, 2.8 pt right of the box centre. */
		labelCenterX: 375.1,
		lineX: 314.44,
		lineSize: 6.75,
		lineFirstBaselineT: 464.68,
		linePitch: 7.8825,
	},
	verify: {
		x: 466.586,
		t0: 450.906,
		size: 73.699,
		labelSize: 6.75,
		labelBaselineT: 443.48,
		labelCenterX: 503.44,
	},
} as const

const V = CERTIFICATE_V11

/** How far below the reference's one-row table everything under box B sits. */
export function shiftFor(rows: number): number {
	return (Math.max(1, rows) - REFERENCE_SIGNER_ROWS) * ROW_PITCH
}

/** The three additive shifts, in pt. See the growth rule in the header. */
export type V11Shifts = {
	top: number
	rows: number
	closing: number
}

function linesOf(clause: CertificateClauseKey): ClauseLines {
	return CERTIFICATE_V11_CLAUSE_LINES[clause]
}

/** Box A's growth: the reserved opening lines past what the reference box holds. */
export function openingGrowth(
	clause: CertificateClauseKey,
	lines: ClauseLines = linesOf(clause)
): number {
	const { opening } = lines
	const total = opening.reduce((sum, count) => sum + count, 0)
	const gaps = Math.max(0, opening.length - 1) * CLAUSE_PARAGRAPH_GAP
	return Math.max(0, total - OPENING_LINES_IN_REFERENCE) * V.clause.leading + gaps
}

/**
 * How far the closing text pushes the notary card (and all under it) down.
 *
 * The card's top edge sits {@link CLOSING_BOTTOM_PAD} under the last baseline,
 * which sits `span` under the first, which sits {@link CLOSING_FIRST_BASELINE}
 * under the table; the reference's own table-to-card gap is already there.
 */
export function closingGrowth(
	clause: CertificateClauseKey,
	lines: ClauseLines = linesOf(clause)
): number {
	const { closing } = lines
	if (closing.length === 0) return 0
	return (
		CLOSING_FIRST_BASELINE + sectionSpan(closing, V.clause.leading) + CLOSING_BOTTOM_PAD - CARD_GAP
	)
}

export function shiftsFor(
	clause: CertificateClauseKey,
	rows: number,
	lines: ClauseLines = linesOf(clause)
): V11Shifts {
	return {
		top: openingGrowth(clause, lines),
		rows: shiftFor(rows),
		closing: closingGrowth(clause, lines),
	}
}

/** What sits under the table: the closing, the card, box C, ENB, eDST, the QR. */
export const belowTable = (shifts: V11Shifts): number => shifts.top + shifts.rows

/** What sits under the closing: the card, box C, ENB, eDST, the QR. */
export const belowClosing = (shifts: V11Shifts): number => belowTable(shifts) + shifts.closing

/** Top-origin edges of the boxes and the table for `rows` signers. */
export function certificateV11Frame(rows: number, clause: CertificateClauseKey = "JURAT") {
	const shifts = shiftsFor(clause, rows)
	const below = belowClosing(shifts)
	return {
		shifts,
		a: { t0: V.a.t0, t1: V.a.t1 + shifts.top },
		b: { t0: V.b.t0 + shifts.top, t1: V.b.t1 + below },
		c: { t0: V.c.t0 + below, t1: V.c.t1 + below },
		tableBottomT: V.table.firstRowBottomT + belowTable(shifts),
		card: { t0: V.card.t0 + below, t1: V.card.t1 + below },
	}
}

/**
 * v11's geometry. Pure in (`signerCount`, `clause`), like v4–v10.
 *
 * Every act takes this layout; the jurat is the reference and the base case.
 * See the growth rule in the header for how the other acts grow.
 */
export function layoutV11(
	signerCount: number,
	capacity: number,
	clause: CertificateClauseKey = "JURAT",
	/** The reserved lines. Production passes none; the spec passes a synthetic act. */
	lines: ClauseLines = linesOf(clause)
): CertificateLayout {
	const rows = Math.min(Math.max(1, Math.trunc(signerCount)), capacity)
	const clauseLines = lines ?? linesOf(clause)
	const shifts: V11Shifts = shiftsFor(clause, rows, clauseLines)
	const top = shifts.top
	const tableBottom = V.table.firstRowBottomT + belowTable(shifts)
	// Everything under the closing (the notary card and below).
	const shift = belowClosing(shifts)
	const t = (value: number) => value + shift

	// --- the table cells: inside the borders -------------------------------
	const edges = V.table.columnEdges
	const bodyTop0 = V.table.headerRuleT + top
	const signerRows = Array.from({ length: rows }, (_unused, index) => {
		const rowTop = bodyTop0 + index * ROW_PITCH
		const rowBottom = rowTop + ROW_PITCH
		// Explicit height: every row's slot is the same size to the last bit, not
		// to the last bit of a subtraction.
		const cell = (left: number, nextLeft: number): Rect => ({
			x: left + BORDER,
			y: yOf(rowBottom),
			width: nextLeft - left - BORDER,
			height: ROW_PITCH - BORDER,
		})
		return {
			name: cell(edges[0]!, edges[1]!),
			identity: cell(edges[1]!, edges[2]!),
			issuance: cell(edges[2]!, edges[3]!),
		}
	})

	// --- the notary card -----------------------------------------------------
	const cardT0 = t(V.card.t0)
	const sealT0 = t(V.card.sealT0)
	const notarySeal = rectT(
		V.card.sealX,
		sealT0,
		V.card.sealX + V.card.sealSize,
		sealT0 + V.card.sealSize
	)
	const notaryQr = rectT(V.card.qrX, sealT0, V.card.qrX + V.card.sealSize, sealT0 + V.card.sealSize)
	const identityLeft = V.card.sealX + V.card.sealSize + 1.5
	const identityRight = V.card.qrX - 1.5
	const notaryIdentity = rectT(
		identityLeft,
		t(V.card.nameBaselineT) - 6.5,
		identityRight,
		t(V.card.lineBaselinesT[2]) + 3
	)
	const cellLeft = V.card.dividerX + BORDER
	const cellRight = V.table.columnEdges[3]!
	// The ink slot: the reference image (90 x 45 at t 266) clipped to start
	// under the card's top border, bottom on t 311.
	const signature = rectT(
		V.card.signatureX,
		cardT0 + BORDER,
		V.card.signatureX + V.card.signatureWidth,
		t(311)
	)
	const signedStamp = rectT(cellLeft, t(311), cellRight, t(319.2))
	const ipLocation = rectT(cellLeft, t(319.2), cellRight, t(330))

	// --- commission rows -------------------------------------------------------
	const detailsLeft = V.boxLeft + BORDER
	const detailsRight = V.c.x1 - BORDER
	const notaryDetailRows = Array.from({ length: DETAIL_ROW_COUNT }, (_unused, index) => {
		const baseline = t(V.details.firstBaselineT + index * V.details.pitch)
		return rectT(detailsLeft, baseline - V.details.above, detailsRight, baseline + V.details.below)
	})
	// The whole inside of box C. The act erases this as one region, so a value
	// that wrapped differently at composition cannot leave its tail behind, and
	// redraws the labels with the values. `notaryDetailRows` are the single-line
	// slots those are drawn into.
	const notaryDetails = rectT(detailsLeft, t(V.c.t0) + BORDER, detailsRight, t(V.c.t1) - BORDER)

	// --- ENB, eDST, verification -----------------------------------------------
	// Centred on the reference's own value centre (0.38 pt left of the box's),
	// between the inner edges of the box's side borders.
	const enbLeft = V.enb.x0 + BORDER
	// The value slot fills the rest of the box under the caption.
	const enb = rectT(enbLeft, t(398.4), 2 * V.enb.valueCenterX - enbLeft, t(418.8))
	const column = (value: number) => t(value)
	const edstLabelHalf = V.edst.x1 - BORDER - 0.5 - V.edst.labelCenterX
	const edst = rectT(
		V.edst.labelCenterX - edstLabelHalf,
		column(V.edst.t0) + BORDER + 0.5,
		V.edst.labelCenterX + edstLabelHalf,
		column(V.edst.ruleT0) - 0.3
	)
	const edstDetails = rectT(
		V.edst.x0 + BORDER + 0.5,
		column(V.edst.ruleT1) + 0.5,
		V.edst.x1 - BORDER - 0.5,
		column(V.edst.t1) - BORDER - 0.5
	)
	const verifyQr = rectT(
		V.verify.x,
		column(V.verify.t0),
		V.verify.x + V.verify.size,
		column(V.verify.t0) + V.verify.size
	)

	// --- the clause: the opening in box A, the closing under the table ----------
	const swornDate = rectT(
		V.clause.x0,
		V.clause.firstBaselineT - V.clause.size,
		V.clause.x1,
		V.clause.bottomT + top
	)
	const closingSpan = sectionSpan(clauseLines.closing, V.clause.leading)
	const closingFirstT = tableBottom + CLOSING_FIRST_BASELINE
	const clauseClosing: Rect | null =
		clauseLines.closing.length === 0
			? null
			: rectT(
					V.clause.x0,
					closingFirstT - V.clause.size,
					V.clause.x1,
					// Last baseline plus the room the erase needs for descenders and the
					// underline under a filled blank.
					closingFirstT + closingSpan + 3
				)

	// The guard: no box edge may pass the body ceiling, whatever caused the
	// growth (signer rows, the opening, the closing). A layout that would
	// reach the footer is refused here, by name, not drawn over it.
	const closingBottomT = clauseLines.closing.length === 0 ? 0 : closingFirstT + closingSpan + 3
	const bodyEdges: Array<[string, number]> = [
		["box B (the signer table)", t(V.b.t1)],
		["box C (the commission details)", t(V.c.t1)],
		["the notary card", t(V.card.t1)],
		["the ENB box", t(V.enb.t1)],
		["the eDST box", t(V.edst.t1)],
		["the verification QR", t(V.verify.t0) + V.verify.size],
		["the closing text", closingBottomT],
	]
	for (const [edge, edgeT] of bodyEdges) {
		if (edgeT > BODY_LIMIT_T + 1e-6) {
			throw new CertificateLayoutOverflowError({
				edge,
				edgeT,
				limitT: BODY_LIMIT_T,
				detail: `${clause}, ${rows} signer row(s), shifts top ${shifts.top.toFixed(2)} / rows ${shifts.rows.toFixed(2)} / closing ${shifts.closing.toFixed(2)}`,
			})
		}
	}

	return {
		version: CERTIFICATE_V11_VERSION,
		clause,
		pageCount: 1,
		signerCapacity: rows,
		rects: {
			signature,
			notarySeal,
			notaryIdentity,
			notaryDetails,
			notaryDetailRows,
			enb,
			edst,
			edstDetails,
			swornDate,
			...(clauseClosing ? { clauseClosing } : {}),
			signedStamp,
			ipLocation,
			verifyQr,
			notaryQr,
			signerRows,
		},
		bounds: {
			left: V.boxLeft,
			right: V.boxRight,
			top: yOf(V.a.t0),
			bottom: yOf(t(V.c.t1)),
			contentWidth: V.boxRight - V.boxLeft,
			swornTop: yOf(V.a.t0),
			tableTop: yOf(V.table.headerT0 + top),
			notaryTop: yOf(cardT0),
			detailsTop: yOf(t(V.c.t0)),
			scLinkTop: yOf(792),
			shifts,
			containers: [
				rectT(V.boxLeft, V.a.t0, V.boxRight, V.a.t1 + top),
				rectT(V.boxLeft, V.b.t0 + top, V.boxRight, t(V.b.t1)),
				rectT(V.boxLeft, t(V.c.t0), V.c.x1, t(V.c.t1)),
			],
		},
	}
}

// ------------------------------------------- the left-margin signature strip ---

/**
 * QLegal host patch: the parties' signatures on the left margin.
 *
 * An instrument affecting land is signed by the parties on the left margin of
 * the certificate page as well (the Supreme Court's Template 2, "Contract
 * Affecting Land"). v11's boxes run from margin to margin, so a clause whose
 * certificate carries the strip draws the whole v11 body at {@link
 * CERTIFICATE_V11_MARGIN.scale}, anchored at the top-right corner of box A,
 * and the strip takes the freed left margin. Nothing inside the body moves
 * relative to anything else: the renderers draw the unchanged base layout
 * under one `cm`, and every rect the layout returns is mapped to the page, so
 * the notary's locked field, the act's white-outs and the merge all land on
 * what is printed.
 *
 * Top-origin pt, like the rest of this file.
 */
export const CERTIFICATE_V11_MARGIN = {
	/** The body's scale. 0.9 frees 54 pt; the clause sets at 10.1 pt. */
	scale: 0.9,
	/** The strip's outer box: the page margin's left edge to just short of the body. */
	stripX0: BOX_LEFT,
	stripX1: 73.5,
	/** The ink cell of each slot (outer edges), then the label column beside it. */
	inkX0: 28.5,
	inkX1: 54.5,
	labelX1: 70.5,
	/** Padding inside the strip above the first slot and below the last. */
	pad: 3,
	/** Space between two slots. */
	slotGap: 6,
	/** A lone signer does not get a slot the height of the page. */
	slotMaxHeight: 132,
	labelSize: 7,
} as const

const M = CERTIFICATE_V11_MARGIN

/** The `cm` that maps the base body onto the page: x' = scale·x + dx, y' = scale·y + dy. */
export type CertificateBodyTransform = { scale: number; dx: number; dy: number }

/** Anchored at box A's top-right corner, so the page header and the right margin stay. */
export function marginBodyTransform(): CertificateBodyTransform {
	const s = M.scale
	return { scale: s, dx: BOX_RIGHT * (1 - s), dy: yOf(V.a.t0) * (1 - s) }
}

export function mapRectToPage(rect: Rect, transform: CertificateBodyTransform): Rect {
	const { scale, dx, dy } = transform
	return {
		x: dx + scale * rect.x,
		y: dy + scale * rect.y,
		width: scale * rect.width,
		height: scale * rect.height,
	}
}

function isRect(value: unknown): value is Rect {
	if (!value || typeof value !== "object") return false
	const r = value as Record<string, unknown>
	return (
		typeof r.x === "number" &&
		typeof r.y === "number" &&
		typeof r.width === "number" &&
		typeof r.height === "number"
	)
}

/** Every rect under `value` (a rect, an array, or a record of either), mapped. */
function mapRects<T>(value: T, transform: CertificateBodyTransform): T {
	if (isRect(value)) return mapRectToPage(value, transform) as T
	if (Array.isArray(value)) return value.map(item => mapRects(item, transform)) as T
	if (value && typeof value === "object") {
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, mapRects(item, transform)])
		) as T
	}
	return value
}

/**
 * Top-origin extents of the strip and its slots for a body whose box C ends
 * at `bodyBottomT` (page space), one slot per reserved signer row.
 */
export function marginStripT(
	slots: number,
	bodyBottomT: number
): { t0: number; t1: number; slots: Array<{ t0: number; t1: number }> } {
	const t0 = V.a.t0
	const t1 = bodyBottomT
	const count = Math.max(1, Math.trunc(slots))
	const room = t1 - t0 - 2 * M.pad - (count - 1) * M.slotGap
	const height = Math.min(M.slotMaxHeight, room / count)
	return {
		t0,
		t1,
		slots: Array.from({ length: count }, (_unused, index) => {
			const top = t0 + M.pad + index * (height + M.slotGap)
			return { t0: top, t1: top + height }
		}),
	}
}

/**
 * The base v11 layout with its body scaled into the page right of the strip.
 *
 * `body.base` is the unmapped layout the renderers draw under the `cm`;
 * everything else is in page space. `rects.marginSignatures` are the ink
 * slots, inside each cell's border, one per reserved signer row.
 */
export function withMarginSignatureStrip(base: CertificateLayout): CertificateLayout {
	const transform = marginBodyTransform()
	const map = (y: number) => transform.dy + transform.scale * y
	const mapX = (x: number) => transform.dx + transform.scale * x
	const bottom = map(base.bounds.bottom)
	const strip = marginStripT(base.signerCapacity, A4_PAGE_HEIGHT - bottom)
	const marginSignatures = strip.slots.map(slot =>
		rectT(M.inkX0 + BORDER, slot.t0 + BORDER, M.inkX1 - BORDER, slot.t1 - BORDER)
	)
	const { shifts, containers, scLinkTop } = base.bounds
	return {
		...base,
		rects: { ...mapRects(base.rects, transform), marginSignatures },
		bounds: {
			left: mapX(base.bounds.left),
			right: mapX(base.bounds.right),
			top: map(base.bounds.top),
			bottom,
			contentWidth: transform.scale * base.bounds.contentWidth,
			swornTop: map(base.bounds.swornTop),
			tableTop: map(base.bounds.tableTop),
			notaryTop: map(base.bounds.notaryTop),
			detailsTop: map(base.bounds.detailsTop),
			// The footer is not part of the body.
			scLinkTop,
			...(containers ? { containers: containers.map(rect => mapRectToPage(rect, transform)) } : {}),
			...(shifts ? { shifts } : {}),
		},
		body: { ...transform, base },
	}
}

/**
 * The margin slots as signing-field boxes, top to bottom: top-left origin on
 * the {@link A4_PAGE_HEIGHT} page the editor and the merge use, with the
 * clockwise rotation (270) that sets a signature bottom-to-top along the
 * margin, as the Supreme Court sample shows it. A host creates its locked
 * party fields on these; empty on a layout without margin slots.
 */
export function marginSignatureFieldBoxes(
	layout: CertificateLayout
): Array<{ x: number; y: number; width: number; height: number; rotation: 270 }> {
	return (layout.rects.marginSignatures ?? []).map(rect => ({
		x: rect.x,
		y: A4_PAGE_HEIGHT - rect.y - rect.height,
		width: rect.width,
		height: rect.height,
		rotation: 270,
	}))
}
