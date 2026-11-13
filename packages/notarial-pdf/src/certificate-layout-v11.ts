import type { CertificateLayout, Rect } from "./certificate-layout.js"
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
 * Rows added for a second and later signer push everything below box B down
 * by {@link ROW_PITCH} each; nothing else moves.
 */

export const CERTIFICATE_V11_VERSION = 11

/** Border weight of every box and cell rule in the reference. */
export const BORDER = 0.75

/** Distance between two body rows' top borders. */
export const ROW_PITCH = 22.852

/** Reference body-row count. More signers extend box B and move what is below. */
export const REFERENCE_SIGNER_ROWS = 1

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
		/** Four lines fit above the box floor; the act shrinks past that. */
		bottomT: 171.98,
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

/** Top-origin edges of the boxes and the table for `rows` signers. */
export function certificateV11Frame(rows: number) {
	const shift = shiftFor(rows)
	return {
		shift,
		a: V.a,
		b: { t0: V.b.t0, t1: V.b.t1 + shift },
		c: { t0: V.c.t0 + shift, t1: V.c.t1 + shift },
		tableBottomT: V.table.firstRowBottomT + shift,
		card: { t0: V.card.t0 + shift, t1: V.card.t1 + shift },
	}
}

/**
 * v11's geometry. Pure in `signerCount` (clamped to the reserved capacity), like v4–v10.
 *
 * JURAT only: the reference is a jurat, and the other acts keep v10 until
 * they have a reference of their own. See `certificateLayoutVersionForClause`.
 */
export function layoutV11(signerCount: number, capacity: number): CertificateLayout {
	const rows = Math.min(Math.max(1, Math.trunc(signerCount)), capacity)
	const shift = shiftFor(rows)
	const t = (value: number) => value + shift

	// --- the table cells: inside the borders -------------------------------
	const edges = V.table.columnEdges
	const bodyTop0 = V.table.headerRuleT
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
	const enb = rectT(enbLeft, t(398.4), 2 * V.enb.valueCenterX - enbLeft, t(418.8))
	const edstLabelHalf = V.edst.x1 - BORDER - 0.5 - V.edst.labelCenterX
	const edst = rectT(
		V.edst.labelCenterX - edstLabelHalf,
		t(V.edst.t0) + BORDER + 0.5,
		V.edst.labelCenterX + edstLabelHalf,
		t(V.edst.ruleT0) - 0.3
	)
	const edstDetails = rectT(
		V.edst.x0 + BORDER + 0.5,
		t(V.edst.ruleT1) + 0.5,
		V.edst.x1 - BORDER - 0.5,
		t(V.edst.t1) - BORDER - 0.5
	)
	const verifyQr = rectT(
		V.verify.x,
		t(V.verify.t0),
		V.verify.x + V.verify.size,
		t(V.verify.t0) + V.verify.size
	)

	// --- the clause body ------------------------------------------------------
	const swornDate = rectT(
		V.clause.x0,
		V.clause.firstBaselineT - V.clause.size,
		V.clause.x1,
		V.clause.bottomT
	)

	return {
		version: CERTIFICATE_V11_VERSION,
		clause: "JURAT",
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
			tableTop: yOf(V.table.headerT0),
			notaryTop: yOf(cardT0),
			detailsTop: yOf(t(V.c.t0)),
			scLinkTop: yOf(792),
			containers: [
				rectT(V.boxLeft, V.a.t0, V.boxRight, V.a.t1),
				rectT(V.boxLeft, V.b.t0, V.boxRight, t(V.b.t1)),
				rectT(V.boxLeft, t(V.c.t0), V.c.x1, t(V.c.t1)),
			],
		},
	}
}
