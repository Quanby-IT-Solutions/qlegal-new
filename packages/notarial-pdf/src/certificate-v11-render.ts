import {
	concatTransformationMatrix,
	degrees,
	popGraphicsState,
	pushGraphicsState,
	rgb,
	StandardFontEmbedder,
	StandardFonts,
	type Color,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"

import { certificateClauseSections } from "@repo/qsign-contracts/jurat-layout"

import {
	belowClosing,
	belowTable,
	BORDER,
	CERTIFICATE_V11,
	CERTIFICATE_V11_MARGIN,
	CLAUSE_PARAGRAPH_GAP,
	mapRectToPage,
	marginStripT,
	rectT,
	ROW_PITCH,
	shiftFor,
	yOf,
	type V11Shifts,
} from "./certificate-layout-v11.js"
import {
	CERTIFICATE_DETAIL_LABELS,
	type CertificateLayout,
	type Rect,
} from "./certificate-layout.js"
import {
	clauseSignerCountFromRows,
	drawClauseParagraphs,
	type ClauseMetrics,
} from "./clause-paragraphs.js"
import { substituteClauseTokens } from "./clause-tokens.js"
import { NotarialRenderError } from "./errors.js"
import { sanitizeWinAnsi, wrapText } from "./render-jurat.js"
import type {
	CertificateFaces,
	ResolvedCertificateImages,
	ResolvedCertificateValues,
} from "./resolve-certificate.js"
import { drawLinkedQrCode, drawQrCode } from "./stamp-verification.js"
import { stripTextInPageRects } from "./strip-text-in-rects.js"

/**
 * Drawing for the v11 certificate page.
 *
 * Both moments draw through here — registration (`composeCertificateTemplate`)
 * and the act (`resolveCertificatePageV11`) — so the composed page and the
 * sealed page cannot disagree about where a glyph goes. Positions are the
 * measurements in `certificate-layout-v11.ts`; nothing is derived by eye.
 *
 * ## Why this is a module of its own and not a branch in v10's painters
 *
 * v10's painters are shared by v5–v10 and carry their quirks (a left pad of 2
 * pt, a 2 pt line leading, a 216 x 108 Rule I seal). Branching them would
 * either move a v10 glyph or leave v11 approximating. v10's bytes are pinned by
 * `certificate-frozen-layouts.spec.ts`; v11 is drawn here, from absolute
 * baselines, and v10's functions are not edited.
 */

const V = CERTIFICATE_V11
const BLACK = rgb(0, 0, 0)
const PAPER = rgb(1, 1, 1)
const LABEL_GRAY = rgb(V.details.labelGray, V.details.labelGray, V.details.labelGray)
const HEADER_FILL = rgb(V.headerFill, V.headerFill, V.headerFill)

export type V11Faces = {
	times: PDFFont
	timesBold: PDFFont
	helvetica: PDFFont
	helveticaBold: PDFFont
}

/** The overlay's faces, as v11 names them. A missing serif pair falls back to Helvetica. */
export function v11Faces(fonts: CertificateFaces): V11Faces {
	return {
		times: fonts.serifRegular ?? fonts.regular,
		timesBold: fonts.serifBold ?? fonts.bold,
		helvetica: fonts.regular,
		helveticaBold: fonts.bold,
	}
}

export const V11_CLAUSE_METRICS: ClauseMetrics = {
	size: V.clause.size,
	leading: V.clause.leading,
	paragraphGap: CLAUSE_PARAGRAPH_GAP,
	wrapTolerance: V.clause.wrapTolerance,
	underlineOffset: V.clause.underlineOffset,
	underlineThickness: V.clause.underlineThickness,
	mergeUnderline: true,
}

/** Everything v11 prints that is not static chrome. Empty strings draw nothing. */
export type V11Values = Pick<
	ResolvedCertificateValues,
	| "enbEntry"
	| "edstLabel"
	| "edstDetails"
	| "swornDate"
	| "signedStamp"
	| "ipLocation"
	| "signerRows"
> & {
	clauseFacts?: {
		totalPages: number
		parcels: number
		signerCount?: number
		/** Land acknowledgment: the text in the pages and parcels blanks. */
		pagesInWords?: string
		parcelsInWords?: string
	}
	clauseOverride?: string
	/** Act title. Omitted prints the layout's own (JURAT). */
	title?: string
	/** Null leaves the notary-dependent areas blank (an unclaimed jurat). */
	notary: {
		name: string
		rollLines: string[]
		details: Array<{ label: string; value: string }>
	} | null
}

// --------------------------------------------------------------- helpers ---

/** The layout's own shifts; a layout built without them is the reference's rows only. */
function shiftsOf(layout: CertificateLayout): V11Shifts {
	return layout.bounds.shifts ?? { top: 0, rows: shiftFor(layout.signerCapacity), closing: 0 }
}

/** How far the notary card and everything under it sits below the reference. */
function shiftOf(layout: CertificateLayout): number {
	return belowClosing(shiftsOf(layout))
}

function clean(text: string, font: PDFFont): string {
	return sanitizeWinAnsi(text, font)
}

/** Ellipsis-fit, never shrinking. */
function ellipsize(text: string, font: PDFFont, size: number, maxWidth: number): string {
	if (maxWidth <= 0) return ""
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
	for (let end = text.length - 1; end > 0; end--) {
		const candidate = `${text.slice(0, end).trimEnd()}...`
		if (font.widthOfTextAtSize(candidate, size) <= maxWidth) return candidate
	}
	return ""
}

/**
 * Signer-table cell lines. Prefer wrapping over clipping a legal ID number.
 *
 * Identity cells of the form `<type> ID Number: <number>` break before
 * `ID Number:` when the whole string does not fit, so the number usually lands
 * intact on the second line. Other cells wrap on spaces. At most two lines fit
 * the fixed {@link ROW_PITCH}; a leftover overflow is ellipsized on the last
 * line only.
 */
export function fitSignerCellLines(
	text: string,
	font: PDFFont,
	size: number,
	maxWidth: number,
	maxLines = 2
): string[] {
	if (!text) return [""]
	if (maxWidth <= 0 || maxLines < 1) return [ellipsize(text, font, size, maxWidth)]
	if (font.widthOfTextAtSize(text, size) <= maxWidth) return [text]

	const idMarker = "ID Number:"
	const idAt = text.indexOf(idMarker)
	let lines: string[] =
		idAt > 0
			? [text.slice(0, idAt).trimEnd(), text.slice(idAt).trimStart()].filter(Boolean)
			: wrapText(text, font, size, maxWidth)

	// Preferred ID break did not help (or was unavailable) — wrap on spaces / hard breaks.
	if (lines.length === 1 || lines.some(line => font.widthOfTextAtSize(line, size) > maxWidth)) {
		lines = wrapText(text, font, size, maxWidth)
	}

	const kept = lines.slice(0, maxLines)
	return kept.map((line, index) => {
		const overflowTail = index === kept.length - 1 && lines.length > maxLines
		return overflowTail || font.widthOfTextAtSize(line, size) > maxWidth
			? ellipsize(line, font, size, maxWidth)
			: line
	})
}

type Measure = { widthOfTextAtSize(text: string, size: number): number }

/** Standard-font metrics, no document needed, so a refusal precedes any PDF. */
function measureFont(face: StandardFonts.TimesRoman | StandardFonts.TimesRomanBold): Measure {
	return StandardFontEmbedder.for(face as unknown as Parameters<typeof StandardFontEmbedder.for>[0])
}

/**
 * Refuse a notary name or roll that the compact card would have to clip.
 *
 * The card shrinks a long name down to 75% and would then ellipsize it, which
 * silently drops the end of a legal name. Rule I never allowed that on the
 * seal (`assertRuleISealText`), so v11 keeps the same contract: the render
 * fails with `SEAL_NAME_TOO_LONG` BEFORE any PDF exists, and the host maps it
 * to the same 400 it always has. The check is the card's own measurement:
 * the capitalised name at its 75% floor, and the roll line at full size, in
 * the identity column's width.
 */
export function assertNotaryTextFitsV11(
	input: { fullName: string; rollNumber: string },
	layout: CertificateLayout
): void {
	// The card is drawn in the body's own units; a scaled body scales the text with it.
	const room = (layout.body?.base ?? layout).rects.notaryIdentity.width
	const bold = measureFont(StandardFonts.TimesRomanBold)
	const roman = measureFont(StandardFonts.TimesRoman)
	const floor = V.card.nameSize * 0.75
	const name = input.fullName.toUpperCase()
	const roll = `Roll of Attorneys No. ${input.rollNumber}`
	if (
		(name.trim() && bold.widthOfTextAtSize(name, floor) > room + 0.01) ||
		roman.widthOfTextAtSize(roll, V.card.lineSize) > room + 0.01
	) {
		throw new NotarialRenderError(
			`SEAL_NAME_TOO_LONG: the ENP name or roll number does not fit the notary card (${room.toFixed(0)} pt wide).`,
			{ code: "SEAL_NAME_TOO_LONG" }
		)
	}
}

/** Shrink in quarter-point steps down to `minSize` (default 75% of `size`), then ellipsize. */
function shrinkToFit(
	text: string,
	font: PDFFont,
	size: number,
	maxWidth: number,
	minSize = size * 0.75
): { text: string; size: number } {
	let current = size
	const floor = minSize
	while (current > floor && font.widthOfTextAtSize(text, current) > maxWidth) current -= 0.25
	return { text: ellipsize(text, font, current, maxWidth), size: current }
}

function drawAt(
	page: PDFPage,
	text: string,
	font: PDFFont,
	size: number,
	x: number,
	baselineT: number,
	color: Color = BLACK
) {
	if (!text) return
	page.drawText(text, { x, y: yOf(baselineT), size, font, color })
}

function drawCentredAt(
	page: PDFPage,
	text: string,
	font: PDFFont,
	size: number,
	centerX: number,
	baselineT: number,
	color: Color = BLACK
) {
	if (!text) return
	drawAt(page, text, font, size, centerX - font.widthOfTextAtSize(text, size) / 2, baselineT, color)
}

/** A solid rectangle between top-origin extents: the browser's border strips. */
function fillT(
	page: PDFPage,
	x0: number,
	t0: number,
	x1: number,
	t1: number,
	color: Color = BLACK
) {
	const r = rectT(x0, t0, x1, t1)
	page.drawRectangle({ ...r, color })
}

/** A hollow box by its OUTER edges, border inside them. */
function outline(page: PDFPage, outer: Rect) {
	const half = BORDER / 2
	page.drawRectangle({
		x: outer.x + half,
		y: outer.y + half,
		width: outer.width - BORDER,
		height: outer.height - BORDER,
		borderWidth: BORDER,
		borderColor: BLACK,
	})
}

/**
 * Clear space kept under the ink, in pt.
 *
 * The slot (and the locked notary field that pins it) ends at t 311, and the
 * "Digitally signed on ..." line's cap height reaches t ~310.5. The reference's
 * own 90 x 45 signature image carries transparent padding at the bottom, so
 * its strokes never reach the text. A trimmed ink image has no padding, so the
 * ink is fitted into the slot minus this clearance, bottom-centred above it.
 */
export const INK_BOTTOM_CLEARANCE = 5

/** The ink's placement in its slot: aspect-preserved, centred, above the clearance. */
export function fitInkInSlotV11(
	image: { width: number; height: number },
	slot: Rect
): { x: number; y: number; width: number; height: number } {
	const room = Math.max(1, slot.height - INK_BOTTOM_CLEARANCE)
	const scale = Math.min(slot.width / image.width, room / image.height)
	const width = image.width * scale
	const height = image.height * scale
	return {
		x: slot.x + (slot.width - width) / 2,
		y: slot.y + INK_BOTTOM_CLEARANCE,
		width,
		height,
	}
}

// ---------------------------------------------------------------- chrome ---

/**
 * The static page: the three boxes, the signer table, the notary card's
 * frame, the ENB and eDST boxes and their printed captions, and the QR
 * captions. Nothing here depends on an act or a notary.
 */
export function drawCertificateChromeV11(
	page: PDFPage,
	faces: V11Faces,
	layout: CertificateLayout
): void {
	const shift = shiftOf(layout)
	const shifts = shiftsOf(layout)
	const top = shifts.top
	const rows = layout.signerCapacity
	const [a, b, c] = layout.bounds.containers ?? []
	if (!a || !b || !c) throw new Error("v11 layout has no containers")

	// --- A, B, C -------------------------------------------------------------
	outline(page, a)
	outline(page, b)
	outline(page, c)

	// --- the signer table ------------------------------------------------------
	const t = V.table
	const edges = t.columnEdges
	// Header cells' fill, inside the borders.
	for (let k = 0; k < 3; k++) {
		const left = edges[k]! + BORDER
		const right = k === 2 ? t.x1 - BORDER : edges[k + 1]!
		fillT(page, left, t.headerFillT0 + top, right, t.headerFillT1 + top, HEADER_FILL)
	}
	// Horizontal rules: the top, the header/body rule, and one under each row.
	const ruleTops = [
		t.headerT0 + top,
		...Array.from({ length: rows + 1 }, (_u, i) => t.headerRuleT + top + i * ROW_PITCH),
	]
	for (const top of ruleTops) fillT(page, t.x0, top, t.x1 - 0.004, top + BORDER)
	// Vertical rules, full height of the table.
	const tableBottom = t.firstRowBottomT + belowTable(shifts)
	for (const left of edges) fillT(page, left, t.headerT0 + top, left + BORDER, tableBottom)

	const headers = ["NAME OF SIGNERS", "VALID ID AND NUMBER", "DATE AND PLACE OF ISSUANCE"]
	headers.forEach((label, k) => {
		const left = edges[k]!
		const right = k === 2 ? t.x1 : edges[k + 1]! + BORDER
		drawCentredAt(
			page,
			label,
			faces.timesBold,
			t.headerSize,
			(left + right) / 2,
			t.headerBaselineT + top
		)
	})

	// --- the notary card -------------------------------------------------------
	const card = V.card
	const cardT0 = card.t0 + shift
	const cardT1 = card.t1 + shift
	for (const top of [cardT0, cardT1 - BORDER])
		fillT(page, card.x0, top, card.x1 - 0.004, top + BORDER)
	for (const left of [card.x0, card.dividerX, V.table.columnEdges[3]!]) {
		fillT(page, left, cardT0, left + BORDER, cardT1)
	}

	// --- ENB -------------------------------------------------------------------
	const column = shift
	const enb = rectT(V.enb.x0, V.enb.t0 + shift, V.enb.x1, V.enb.t1 + shift)
	outline(page, enb)
	drawCentredAt(
		page,
		"ENB Document Entry No.",
		faces.timesBold,
		V.enb.headingSize,
		V.enb.centerX,
		V.enb.headingBaselineT + shift
	)
	drawCentredAt(
		page,
		clean("Doc No. \u00b7 Page No. \u00b7 Month No. \u00b7 Series Year", faces.helvetica),
		faces.helvetica,
		V.enb.captionSize,
		V.enb.centerX,
		V.enb.captionBaselineT + shift,
		rgb(V.enb.captionGray, V.enb.captionGray, V.enb.captionGray)
	)

	// --- eDST ------------------------------------------------------------------
	outline(page, rectT(V.edst.x0, V.edst.t0 + column, V.edst.x1, V.edst.t1 + column))
	fillT(
		page,
		V.edst.x0 + BORDER,
		V.edst.ruleT0 + column,
		V.edst.x1 - BORDER,
		V.edst.ruleT1 + column
	)

	// --- verification ------------------------------------------------------------
	drawCentredAt(
		page,
		"ENP Document Verification",
		faces.helveticaBold,
		V.verify.labelSize,
		V.verify.labelCenterX,
		V.verify.labelBaselineT + column
	)
}

// ---------------------------------------------------------------- values ---

/**
 * One commission row per label, each wrapped inside the value column.
 *
 * A wrapped value pushes the rows under it down by one leading per extra
 * line, inside box C (which keeps ~50 pt spare under the ninth row, room for
 * four wrapped lines). The act erases the whole inside of C, so how these
 * wrapped at composition cannot leave anything behind.
 */
export function stackDetailRowsV11(
	layout: CertificateLayout,
	values: string[],
	font: PDFFont
): Array<{ baselineT: number; lines: string[] }> {
	const size = V.details.size
	const leading = size + 2
	const first = layout.rects.notaryDetailRows[0]
	if (!first) return []
	const maxWidth = Math.max(0, first.x + first.width - V.details.valueX - 2)
	let extra = 0
	return layout.rects.notaryDetailRows.map((_row, index) => {
		const raw = clean(values[index] ?? "", font)
		let lines = raw ? wrapText(raw, font, size, maxWidth) : [""]
		if (lines.length > 4) {
			lines = lines.slice(0, 4)
			lines[3] = ellipsize(`${lines[3]}...`, font, size, maxWidth)
		}
		const baselineT =
			V.details.firstBaselineT + index * V.details.pitch + shiftOf(layout) + extra * leading
		extra += Math.max(0, lines.length - 1)
		return { baselineT, lines }
	})
}

function drawDetails(
	page: PDFPage,
	faces: V11Faces,
	layout: CertificateLayout,
	notary: V11Values["notary"]
) {
	const labelFont = faces.times
	const valueFont = faces.times
	const size = V.details.size
	const leading = size + 2
	const stacked = stackDetailRowsV11(
		layout,
		CERTIFICATE_DETAIL_LABELS.map((label, index) => notary?.details[index]?.value ?? ""),
		valueFont
	)
	stacked.forEach((row, index) => {
		const label = notary?.details[index]?.label ?? CERTIFICATE_DETAIL_LABELS[index]
		drawAt(
			page,
			clean(`${label}:`, labelFont),
			labelFont,
			size,
			V.details.labelX,
			row.baselineT,
			LABEL_GRAY
		)
		row.lines.forEach((line, lineIndex) => {
			drawAt(page, line, valueFont, size, V.details.valueX, row.baselineT + lineIndex * leading)
		})
	})
}

function drawNotaryCard(
	page: PDFPage,
	faces: V11Faces,
	layout: CertificateLayout,
	notary: V11Values["notary"],
	courtSeal: PDFImage | null
) {
	const card = V.card
	const shift = shiftOf(layout)

	// The Supreme Court seal: a fixed asset, drawn whoever the notary is.
	if (courtSeal) {
		const slot = layout.rects.notarySeal
		const aspect = courtSeal.width / courtSeal.height
		const width = aspect >= 1 ? slot.width : slot.width * aspect
		const height = aspect >= 1 ? slot.height / aspect : slot.height
		page.drawImage(courtSeal, {
			x: slot.x + (slot.width - width) / 2,
			y: slot.y + (slot.height - height) / 2,
			width,
			height,
		})
	}

	if (!notary) return
	const room = layout.rects.notaryIdentity.width
	const name = shrinkToFit(
		clean(notary.name.toUpperCase(), faces.timesBold),
		faces.timesBold,
		card.nameSize,
		room
	)
	drawCentredAt(
		page,
		name.text,
		faces.timesBold,
		name.size,
		card.identityCenterX,
		card.nameBaselineT + shift
	)
	notary.rollLines.slice(0, 3).forEach((line, index) => {
		const fitted = shrinkToFit(clean(line, faces.times), faces.times, card.lineSize, room)
		drawCentredAt(
			page,
			fitted.text,
			faces.times,
			fitted.size,
			card.identityCenterX,
			card.lineBaselinesT[index]! + shift
		)
	})
}

/**
 * Every value the page carries, drawn without erasing anything. The composer
 * calls this on blank paper; the act calls it after erasing.
 */
export function drawCertificateValuesV11(
	page: PDFPage,
	faces: V11Faces,
	layout: CertificateLayout,
	values: V11Values,
	courtSeal: PDFImage | null
): void {
	const shift = shiftOf(layout)

	// --- title and clause --------------------------------------------------------
	// The act's own template: its title and its wording, split around the signer
	// table. The jurat is the reference (an opening, no closing); every other act
	// keeps the title and sections its own template defines.
	const clause = layout.clause ?? "JURAT"
	const facts = {
		// No date yet reads as a blank to be filled, not a missing word.
		date: values.swornDate || "                              ",
		totalPages: values.clauseFacts?.totalPages ?? 2,
		parcels: values.clauseFacts?.parcels ?? 1,
		signerCount: values.clauseFacts?.signerCount ?? clauseSignerCountFromRows(values.signerRows),
		...(values.clauseFacts?.pagesInWords ? { pagesInWords: values.clauseFacts.pagesInWords } : {}),
		...(values.clauseFacts?.parcelsInWords
			? { parcelsInWords: values.clauseFacts.parcelsInWords }
			: {}),
	}
	const sections = certificateClauseSections(clause, facts)
	const title = values.title?.trim() || sections.title
	drawCentredAt(
		page,
		clean(title, faces.timesBold),
		faces.timesBold,
		V.title.size,
		V.pageCenterX,
		V.title.baselineT
	)
	const clauseFaces = {
		regular: faces.helvetica,
		bold: faces.helveticaBold,
		serifRegular: faces.times,
		serifBold: faces.timesBold,
	}
	if (values.clauseOverride) {
		// The host's own wording replaces the act's whole template, as in v8-v10:
		// it is set into the opening rect and the closing region stays blank.
		// QLegal host patch (T-015b): `{{pages}}` is filled from the clause facts.
		const override = values.clauseFacts
			? substituteClauseTokens(values.clauseOverride, { totalPages: values.clauseFacts.totalPages })
			: values.clauseOverride
		drawClauseParagraphs(
			page,
			layout.rects.swornDate,
			[[{ text: override }]],
			clauseFaces,
			V11_CLAUSE_METRICS
		)
	} else {
		drawClauseParagraphs(
			page,
			layout.rects.swornDate,
			sections.opening,
			clauseFaces,
			V11_CLAUSE_METRICS
		)
		if (layout.rects.clauseClosing && sections.closing.length > 0) {
			drawClauseParagraphs(
				page,
				layout.rects.clauseClosing,
				sections.closing,
				clauseFaces,
				V11_CLAUSE_METRICS
			)
		}
	}

	// --- signer rows -----------------------------------------------------------
	const edges = V.table.columnEdges
	const bodySize = V.table.bodySize
	const bodyLeading = bodySize + 1.5
	layout.rects.signerRows.forEach((_row, index) => {
		const resolved = values.signerRows[index]
		if (!resolved) return
		const rowBaselineT = V.table.bodyBaselineT + shiftsOf(layout).top + index * ROW_PITCH
		const cells: Array<[string, number, number]> = [
			[resolved.name, edges[0]!, edges[1]!],
			[resolved.identity, edges[1]!, edges[2]!],
			[resolved.issuance, edges[2]!, edges[3]!],
		]
		for (const [raw, left, nextLeft] of cells) {
			const maxWidth = nextLeft - left - V.table.bodyPadX - 3
			const lines = fitSignerCellLines(clean(raw, faces.times), faces.times, bodySize, maxWidth)
			const firstBaselineT = rowBaselineT - ((lines.length - 1) * bodyLeading) / 2
			lines.forEach((line, lineIndex) => {
				drawAt(
					page,
					line,
					faces.times,
					bodySize,
					left + V.table.bodyPadX,
					firstBaselineT + lineIndex * bodyLeading
				)
			})
		}
	})

	// --- the notary card -----------------------------------------------------------
	drawNotaryCard(page, faces, layout, values.notary, courtSeal)
	const metaRoom = layout.rects.signedStamp.width - 6
	for (const [raw, baselineT] of [
		[values.signedStamp, V.card.signedBaselineT],
		[values.ipLocation, V.card.ipBaselineT],
	] as const) {
		if (!raw) continue
		const fitted = shrinkToFit(clean(raw, faces.times), faces.times, V.card.metaSize, metaRoom)
		drawCentredAt(
			page,
			fitted.text,
			faces.times,
			fitted.size,
			V.card.metaCenterX,
			baselineT + shift
		)
	}

	// --- commission rows -----------------------------------------------------------
	drawDetails(page, faces, layout, values.notary)

	// --- ENB entry ------------------------------------------------------------
	const column = shift
	if (values.enbEntry) {
		drawCentredAt(
			page,
			clean(values.enbEntry, faces.timesBold),
			faces.timesBold,
			V.enb.valueSize,
			V.enb.valueCenterX,
			V.enb.valueBaselineT + shift
		)
	}
	if (values.edstLabel) {
		const fitted = shrinkToFit(
			clean(values.edstLabel, faces.timesBold),
			faces.timesBold,
			V.edst.labelSize,
			layout.rects.edst.width - 4
		)
		drawCentredAt(
			page,
			fitted.text,
			faces.timesBold,
			fitted.size,
			V.edst.labelCenterX,
			V.edst.labelBaselineT + column
		)
	}
	// Positional: a missing line leaves its slot empty instead of pulling the next one up.
	const lineRoom = layout.rects.edstDetails
		? layout.rects.edstDetails.x + layout.rects.edstDetails.width - V.edst.lineX
		: 0
	values.edstDetails.slice(0, 5).forEach((line, index) => {
		const text = ellipsize(clean(line, faces.timesBold), faces.timesBold, V.edst.lineSize, lineRoom)
		drawAt(
			page,
			text,
			faces.timesBold,
			V.edst.lineSize,
			V.edst.lineX,
			V.edst.lineFirstBaselineT + index * V.edst.linePitch + column
		)
	})
}

/**
 * The document verification and ENP commission QR symbols, at their own squares.
 *
 * `link` also makes each square a clickable link. Only the resolve pass sets
 * it: resolve erases composition's QR symbols before drawing the final links.
 * Missing commission credentials safely retain the document verification link.
 */
export function drawCertificateQrsV11(
	page: PDFPage,
	layout: CertificateLayout,
	url: string,
	options?: { link?: boolean; commissionUrl?: string | null }
): void {
	if (!url) return
	const draw = options?.link ? drawLinkedQrCode : drawQrCode
	const targets = [
		{ rect: layout.rects.verifyQr, url },
		{ rect: layout.rects.notaryQr, url: options?.commissionUrl || url },
	]
	for (const target of targets) {
		const { rect } = target
		draw(page, target.url, { x: rect.x, y: rect.y, size: rect.width })
	}
}

/** The band the act-title strip covers: the title's own line, inside box A. */
export function certificateTitleRectV11(): Rect {
	return {
		x: V.boxLeft,
		y: yOf(V.title.baselineT) - 3,
		width: V.boxRight - V.boxLeft,
		height: V.title.size + 6,
	}
}

// ------------------------------------------------------------------- act ---

/**
 * The act: erase what the composed page printed, then print the real values.
 *
 * Same contract as v10's `resolveCertificatePage` and the same text-strip, so
 * a preview value cannot survive under the sealed one: the operators are
 * blanked before the white-outs, and this also blanks the notary block and the
 * commission rows, which v11 redraws from the frozen snapshot every time. The
 * rects are disjoint and sit inside the borders, so erase order is free and no
 * rule is ever nicked.
 */
export function resolveCertificatePageV11(
	page: PDFPage,
	values: ResolvedCertificateValues,
	fonts: CertificateFaces,
	images: ResolvedCertificateImages | null,
	layout: CertificateLayout
): Rect[] {
	const faces = v11Faces(fonts)
	// The text-strip reads page space; erasing and drawing happen in the body's
	// own units, under its `cm` when the body is scaled (see `inCertificateBody`).
	const { rects } = layout
	const titleRect = layout.body
		? mapRectToPage(certificateTitleRectV11(), layout.body)
		: certificateTitleRectV11()
	stripTextInPageRects(page, [
		titleRect,
		rects.swornDate,
		...(rects.clauseClosing ? [rects.clauseClosing] : []),
		rects.signedStamp,
		rects.ipLocation,
		rects.enb,
		rects.edst,
		...(rects.edstDetails ? [rects.edstDetails] : []),
		...rects.signerRows.flatMap(row => [row.name, row.identity, row.issuance]),
		rects.notaryIdentity,
		rects.notaryDetails,
	])

	const painted: Rect[] = []
	inCertificateBody(page, layout, body => {
		resolveBodyV11(page, values, faces, images, body, painted)
	})
	if (values.verifyUrl) {
		drawCertificateQrsV11(page, layout, values.verifyUrl, {
			link: true,
			commissionUrl: values.commissionVerifyUrl,
		})
	}
	return layout.body ? painted.map(rect => mapRectToPage(rect, layout.body!)) : painted
}

/** The act's erase-and-draw, in the body's own units. */
function resolveBodyV11(
	page: PDFPage,
	values: ResolvedCertificateValues,
	faces: V11Faces,
	images: ResolvedCertificateImages | null,
	layout: CertificateLayout,
	painted: Rect[]
): void {
	const { rects } = layout
	const erase = (rect: Rect) => {
		page.drawRectangle({ ...rect, color: PAPER })
		painted.push(rect)
	}
	erase(rects.enb)
	erase(rects.edst)
	if (rects.edstDetails) erase(rects.edstDetails)
	for (const row of rects.signerRows) {
		erase(row.name)
		erase(row.identity)
		erase(row.issuance)
	}
	erase(rects.notarySeal)
	erase(rects.notaryIdentity)
	erase(rects.notaryDetails)
	erase(rects.swornDate)
	if (rects.clauseClosing) erase(rects.clauseClosing)
	erase(rects.signedStamp)
	erase(rects.ipLocation)
	erase(rects.verifyQr)
	erase(rects.notaryQr)
	erase(rects.signature)

	drawCertificateValuesV11(
		page,
		faces,
		layout,
		{
			enbEntry: values.enbEntry,
			edstLabel: values.edstLabel,
			edstDetails: values.edstDetails,
			swornDate: values.swornDate,
			...(values.clauseFacts ? { clauseFacts: values.clauseFacts } : {}),
			// QLegal host patch (T-015b): a corrected copy's custom wording survives the resolve.
			...(values.clauseOverride ? { clauseOverride: values.clauseOverride } : {}),
			signedStamp: values.signedStamp,
			ipLocation: values.ipLocation,
			signerRows: values.signerRows,
			...(values.title ? { title: values.title } : {}),
			notary: {
				name: values.notaryName,
				rollLines: values.notaryRollLines,
				details: values.notaryDetails,
			},
		},
		images?.supremeCourtSeal ?? null
	)
	if (images?.signature) {
		page.drawImage(images.signature, fitInkInSlotV11(images.signature, rects.signature))
	}
}

// ------------------------------------------------ the left-margin strip ---

/**
 * Run `draw` with the layout the body is drawn in: the layout itself, or,
 * when the body is scaled to free the left margin, its unmapped base under
 * the body's `cm`. The graphics state is restored afterwards, so nothing
 * drawn after it (the strip, the QR links, the frame) is scaled.
 */
export function inCertificateBody(
	page: PDFPage,
	layout: CertificateLayout,
	draw: (body: CertificateLayout) => void
): void {
	const body = layout.body
	if (!body) {
		draw(layout)
		return
	}
	page.pushOperators(
		pushGraphicsState(),
		concatTransformationMatrix(body.scale, 0, 0, body.scale, body.dx, body.dy)
	)
	try {
		draw(body.base)
	} finally {
		page.pushOperators(popGraphicsState())
	}
}

/** What each margin slot is captioned with, top to bottom. Absent: "Principal". */
export type MarginSignatureLabel = "Principal" | "Witness"

/**
 * The strip: its outer box, one outlined ink cell per slot, and the party's
 * role beside each cell, set bottom-to-top like the Supreme Court sample.
 * Black and white, like the rest of the page. Draws nothing on a layout
 * without margin slots.
 */
export function drawMarginSignatureStripV11(
	page: PDFPage,
	faces: V11Faces,
	layout: CertificateLayout,
	labels: readonly MarginSignatureLabel[] = []
): void {
	const slots = layout.rects.marginSignatures
	if (!slots || slots.length === 0) return
	const M = CERTIFICATE_V11_MARGIN
	const strip = marginStripT(slots.length, yOf(layout.bounds.bottom))
	outline(page, rectT(M.stripX0, strip.t0, M.stripX1, strip.t1))
	strip.slots.forEach((slot, index) => {
		outline(page, rectT(M.inkX0, slot.t0, M.inkX1, slot.t1))
		const label = clean(labels[index] ?? "Principal", faces.times)
		const width = faces.times.widthOfTextAtSize(label, M.labelSize)
		// Rotated 90° anticlockwise the glyphs rise to the LEFT of the
		// baseline, so the baseline sits at the column's right side.
		const baselineX = M.labelX1 - (M.labelX1 - M.inkX1 - M.labelSize) / 2 - 1.5
		const centreY = yOf((slot.t0 + slot.t1) / 2)
		page.drawText(label, {
			x: baselineX,
			y: centreY - width / 2,
			size: M.labelSize,
			font: faces.times,
			color: rgb(0, 0, 0),
			rotate: degrees(90),
		})
	})
}
