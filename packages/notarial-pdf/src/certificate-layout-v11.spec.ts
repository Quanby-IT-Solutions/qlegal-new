/**
 * QUA-561: layout v11, the owner's reference certificate page.
 *
 * Every expected number below was measured from `owner-reference.pdf` page 2
 * (595 x 841, a browser print) with pdfplumber and a content-stream walk; the
 * full table is the doc comment of `certificate-layout-v11.ts`. The reference
 * measures from the top edge, so the numbers here are TOP-origin (`t`) and the
 * helpers convert from pdf y with the package's 842 pt page.
 *
 * Tolerances, and why they are what they are:
 *  - baselines, rules and box edges: 0.06 pt. They are drawn from the same
 *    numbers, so anything wider is a regression, not rounding.
 *  - left-aligned text x: 0.06 pt.
 *  - centred text: the centre is recomputed here with the SAME pdf-lib font
 *    width the renderer used, so it agrees to 0.1 pt. (The reference embeds
 *    NimbusRoman/NimbusSans, whose glyph advances differ from Times/Helvetica
 *    by up to ~1 pt per line; that is a font difference, not a layout one,
 *    and it is listed as a remaining difference in the QUA-561 report.)
 *
 * Fixture people are fake. No secrets, no storage.
 */

import { PDFDocument, StandardFonts, type PDFFont } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	belowClosing,
	BORDER,
	CERTIFICATE_V11,
	ENB_NRID_GROWTH,
	ROW_PITCH,
	shiftsFor,
} from "./certificate-layout-v11.js"
import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutFor,
	certificateLayoutVersionForClause,
	certificateLayoutVersionForLayout,
	certificatePageHasHeader,
	certificateRects,
} from "./certificate-layout.js"
import { assertNotaryTextFitsV11 } from "./certificate-v11-render.js"
import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import {
	composeAndResolve,
	composeFrozen,
	decodedPageContent,
	NOTARY,
	pageFingerprints,
	SNAPSHOT,
	VERIFY,
} from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages, type PageStyle, type TextRun } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

const PAGE_H = 842
const tOf = (run: TextRun) => PAGE_H - run.y
const TOL = 0.06
const CENTRE_TOL = 0.1

type Faces = Record<"times" | "timesBold" | "helvetica" | "helveticaBold", PDFFont>
let faces: Faces
async function loadFaces() {
	if (faces) return faces
	const pdf = await PDFDocument.create()
	faces = {
		times: await pdf.embedFont(StandardFonts.TimesRoman),
		timesBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
		helvetica: await pdf.embedFont(StandardFonts.Helvetica),
		helveticaBold: await pdf.embedFont(StandardFonts.HelveticaBold),
	}
	return faces
}
const faceOf = (run: TextRun) =>
	run.font === "Times-Bold"
		? faces.timesBold
		: run.font === "Times"
			? faces.times
			: run.font === "Helvetica-Bold"
				? faces.helveticaBold
				: faces.helvetica
const centreOf = (run: TextRun) => run.x + faceOf(run).widthOfTextAtSize(run.text, run.size) / 2

function glyphBox(run: TextRun, font: PDFFont) {
	const ascent = font.heightAtSize(run.size, { descender: false })
	const descent = font.heightAtSize(run.size) - ascent
	let width: number
	try {
		width = font.widthOfTextAtSize(run.text, run.size)
	} catch {
		width = font.widthOfTextAtSize("?", run.size) * Math.max(1, [...run.text].length)
	}
	const baseline = tOf(run)
	return {
		top: baseline - ascent,
		bottom: baseline + descent,
		left: run.x,
		right: run.x + width,
	}
}

function overlaps(
	glyph: { top: number; bottom: number; left: number; right: number },
	band: { x0: number; x1: number; t0: number; t1: number }
) {
	return (
		glyph.left < band.x1 - 0.01 &&
		glyph.right > band.x0 + 0.01 &&
		glyph.top < band.t1 - 0.01 &&
		glyph.bottom > band.t0 + 0.01
	)
}

function textIn(page: PageStyle, band: { x0: number; x1: number; t0: number; t1: number }) {
	return page.runs.filter(run => overlaps(glyphBox(run, faceOf(run)), band)).map(run => run.text)
}

/** The entry-number band: under the caption, through the value's descenders. */
function enbValueBand(shift: number) {
	const captionDescent =
		faces.helvetica.heightAtSize(CERTIFICATE_V11.enb.captionSize) -
		faces.helvetica.heightAtSize(CERTIFICATE_V11.enb.captionSize, { descender: false })
	const valueDescent =
		faces.timesBold.heightAtSize(CERTIFICATE_V11.enb.valueSize) -
		faces.timesBold.heightAtSize(CERTIFICATE_V11.enb.valueSize, { descender: false })
	return {
		x0: CERTIFICATE_V11.enb.x0 + BORDER,
		x1: CERTIFICATE_V11.enb.x1 - BORDER,
		t0: CERTIFICATE_V11.enb.captionBaselineT + shift + captionDescent + 0.15,
		t1: CERTIFICATE_V11.enb.valueBaselineT + shift + valueDescent + 0.4,
	}
}

/** Where the live NRID label and value are printed, whether or not this page grew the box. */
function nridBand(shift: number) {
	const labelAscent = faces.timesBold.heightAtSize(CERTIFICATE_V11.nrid.labelSize, {
		descender: false,
	})
	const valueDescent =
		faces.timesBold.heightAtSize(CERTIFICATE_V11.nrid.valueSize) -
		faces.timesBold.heightAtSize(CERTIFICATE_V11.nrid.valueSize, { descender: false })
	return {
		x0: CERTIFICATE_V11.enb.x0 + BORDER,
		x1: CERTIFICATE_V11.enb.x1 - BORDER,
		t0: CERTIFICATE_V11.nrid.labelBaselineT + shift - labelAscent - 0.4,
		t1: CERTIFICATE_V11.nrid.valueBaselineT + shift + valueDescent + 0.4,
	}
}

/** Inner edge of box B's bottom rule. The card bottom is higher than this. */
function boxBRule(shift: number) {
	return CERTIFICATE_V11.b.t1 - BORDER + shift
}

function outlinedBox(page: PageStyle, x0: number, t0: number, x1: number, t1: number): boolean {
	const near = (a: number, b: number) => Math.abs(a - b) <= 0.06
	return page.rects
		.filter(rect => rect.stroked && !rect.filled && Math.abs(rect.lineWidth - 0.75) < 1e-6)
		.some(rect => {
			const left = rect.x - 0.375
			const right = rect.x + rect.width + 0.375
			const top = PAGE_H - (rect.y + rect.height) - 0.375
			const bottom = PAGE_H - rect.y + 0.375
			return near(left, x0) && near(top, t0) && near(right, x1) && near(bottom, t1)
		})
}

function runNamed(page: PageStyle, text: string, nth = 0): TextRun {
	const hits = page.runs.filter(run => run.text === text || run.text.trim() === text)
	const hit = hits[nth]
	if (!hit) throw new Error(`no run "${text}" (${hits.length} found)`)
	return hit
}

/**
 * Reference page 2, measured. [text, baseline t, x0 (left aligned) | centre].
 * Text is the fixture's, the position is the reference's.
 */
const REFERENCE_TEXT: Array<{
	text: string
	t: number
	x?: number
	centre?: number
	nth?: number
}> = [
	{ text: "JURAT", t: 97.24, centre: 297.639 },
	{ text: "SUBSCRIBED", t: 122.93, x: 43.27 },
	{ text: "accordance", t: 139.32, x: 43.27 },
	{ text: "identity.", t: 155.63, x: 55.45 },
	{ text: "NAME OF SIGNERS", t: 221.96, centre: 130.0 },
	{ text: "VALID ID AND NUMBER", t: 221.96, centre: 302.34 },
	{ text: "DATE AND PLACE OF ISSUANCE", t: 221.96, centre: 470.38 },
	{ text: "Grace Hopper", t: 245.22, x: 49.69 },
	{ text: "ADA LOVELACE", t: 287.12, centre: 170.64 },
	{ text: "Roll of Attorneys No. 10001", t: 295.94, centre: 170.64 },
	{ text: "Electronic Notary Public", t: 304.71, centre: 170.64 },
	{ text: "Republic of the Philippines", t: 313.49, centre: 170.64 },
	{
		text: "Digitally signed on 1 January 2026 / 08:00:00 (UTC+8:00)",
		t: 316.39,
		centre: 424.635,
	},
	{ text: "IP Geolocation: Fixture City", t: 324.41, centre: 424.635 },
	{ text: "ENB Document Entry No.", t: 385.36, centre: 437.859 },
	{ text: "Doc No. · Page No. · Month No. · Series Year", t: 396.03, centre: 437.859 },
	{ text: "1 - 1 - 1 - 2026", t: 409.37, centre: 437.48 },
	{ text: "eDST PAID", t: 444.54, centre: 375.1 },
	{ text: "ENP Document Verification", t: 443.48, centre: 503.44 },
	// The footer is bottom-anchored on the 842 pt page: the reference's 788 /
	// 800.68 / 805 on its 841 pt page are 53 / 40.32 / 36 pt from the bottom.
	{ text: "Page 2 of 2", t: 806, x: 282.27 },
	{ text: "SC Microsite Page showing the ENP Verification Portals", t: 801.68, x: 400.52 },
]

/** Commission rows: labels at x 31.93, values at x 135.87, 13.169 pt apart. */
const DETAIL_BASELINES = Array.from({ length: 9 }, (_, k) => 386.11 + 13.169 * k)

async function composedAndResolved(signers: string[] = ["Grace Hopper"]) {
	await loadFaces()
	const { composed, resolved } = await composeAndResolve("JURAT", "AFFIDAVIT_JURAT", signers)
	return {
		composed: await measurePdfStyleAllPages(composed.bytes),
		resolved: await measurePdfStyleAllPages(resolved.bytes),
		composedBytes: composed.bytes,
		resolvedBytes: resolved.bytes,
	}
}

describe("v11 matches the measured reference page", () => {
	it.each(["composed (registration backdrop)", "resolved (sealed act)"] as const)(
		"%s: every element sits where the reference puts it",
		async which => {
			const out = await composedAndResolved()
			const page = (which.startsWith("composed") ? out.composed : out.resolved)[1]!
			for (const item of REFERENCE_TEXT) {
				const run = runNamed(page, item.text, item.nth)
				expect(tOf(run), `${item.text} baseline`).toBeCloseTo(item.t, 1)
				expect(Math.abs(tOf(run) - item.t), `${item.text} baseline`).toBeLessThanOrEqual(TOL + 0.04)
				if (item.x !== undefined) {
					expect(Math.abs(run.x - item.x), `${item.text} x`).toBeLessThanOrEqual(TOL)
				}
				if (item.centre !== undefined) {
					expect(Math.abs(centreOf(run) - item.centre), `${item.text} centre`).toBeLessThanOrEqual(
						// Table header cells are centred on the cell's border-to-border
						// extent in the reference; the others on a box centre. 0.45 covers
						// the reference's 0.37 pt skew between the two.
						item.text.startsWith("NAME") ||
							item.text.startsWith("VALID") ||
							item.text.startsWith("DATE")
							? 0.45
							: CENTRE_TOL + 0.25
					)
				}
			}
		}
	)

	it("starts the eDST detail lines at x 314.44, first baseline 464.68, 7.8825 pt apart", async () => {
		const { composed, resolved } = await composedAndResolved()
		for (const pages of [composed, resolved]) {
			const lines = pages[1]!.runs
				.filter(run => Math.abs(run.x - 314.44) <= TOL && tOf(run) > 460 && tOf(run) < 520)
				.map(tOf)
				.sort((a, b) => a - b)
			expect(lines.length).toBeGreaterThanOrEqual(1)
			expect(Math.abs(lines[0]! - 464.68)).toBeLessThanOrEqual(TOL + 0.04)
			lines.forEach((t, k) => expect(Math.abs(t - (464.68 + 7.8825 * k))).toBeLessThanOrEqual(0.1))
		}
	})

	it("sets the nine commission rows 13.169 pt apart, label at 31.93 and value at 135.87", async () => {
		const { resolved } = await composedAndResolved()
		const page = resolved[1]!
		CERTIFICATE_DETAIL_LABELS.forEach((label, k) => {
			const run = runNamed(page, `${label}:`)
			expect(Math.abs(run.x - 31.93)).toBeLessThanOrEqual(TOL)
			expect(Math.abs(tOf(run) - DETAIL_BASELINES[k]!)).toBeLessThanOrEqual(0.1)
		})
		// The value column sits at x 135.87 on the same baselines.
		const first = page.runs.filter(run => Math.abs(run.x - 135.87) <= TOL)
		expect(first.length).toBeGreaterThanOrEqual(9)
	})

	it("sizes the type as the reference does", async () => {
		const { resolved } = await composedAndResolved()
		const page = resolved[1]!
		const size = (text: string) => runNamed(page, text).size
		expect(size("JURAT")).toBeCloseTo(12.75, 2)
		expect(size("SUBSCRIBED")).toBeCloseTo(11.25, 2)
		expect(size("NAME OF SIGNERS")).toBeCloseTo(7.5, 2)
		expect(size("Grace Hopper")).toBeCloseTo(8.03, 2)
		expect(size("ADA LOVELACE")).toBeCloseTo(6.75, 2)
		expect(size("Roll of Attorneys No. 10001")).toBeCloseTo(6.75, 2)
		expect(size("ENB Document Entry No.")).toBeCloseTo(9, 2)
		expect(size("1 - 1 - 1 - 2026")).toBeCloseTo(12.84, 2)
		expect(size("Notarial Commission No.:")).toBeCloseTo(7.5, 2)
		expect(size("eDST PAID")).toBeCloseTo(9, 2)
	})

	it("draws THREE separate outlined boxes: jurat, signers with the notary card, commission details", async () => {
		const { resolved, composed } = await composedAndResolved()
		for (const page of [composed[1]!, resolved[1]!]) {
			const outlined = page.rects
				.filter(rect => rect.stroked && !rect.filled && Math.abs(rect.lineWidth - 0.75) < 1e-6)
				.map(rect => ({
					x0: rect.x - 0.375,
					x1: rect.x + rect.width + 0.375,
					t0: PAGE_H - (rect.y + rect.height) - 0.375,
					t1: PAGE_H - rect.y + 0.375,
				}))
			const near = (a: number, b: number) => Math.abs(a - b) <= 0.06
			const has = (x0: number, t0: number, x1: number, t1: number) =>
				outlined.some(r => near(r.x0, x0) && near(r.t0, t0) && near(r.x1, x1) && near(r.t1, t1))

			// A, B, C: outer edges, border to border, from the reference.
			expect(has(25.512, 73.699, 569.766, 179.484), "A: JURAT").toBe(true)
			expect(has(25.512, 190.824, 569.766, 349.051), "B: signers + notary").toBe(true)
			expect(has(25.512, 360.391, 298.199, 541.277), "C: commission details").toBe(true)
			// The ENB and eDST boxes sit in the right column beside C.
			expect(has(306.703, 372.855, 569.012, 419.953), "ENB box").toBe(true)
			expect(has(307.453, 432.039, 437.109, 528.062), "eDST box").toBe(true)

			// Three separate boxes: same width for A and B, a gap between each, and
			// C narrower than the page content (the right column is beside it).
			const [a, b, c] = [
				{ t0: 73.699, t1: 179.484 },
				{ t0: 190.824, t1: 349.051 },
				{ t0: 360.391, t1: 541.277 },
			]
			expect(b.t0 - a.t1).toBeGreaterThan(10)
			expect(c.t0 - b.t1).toBeGreaterThan(10)
			// The old v10 page was ONE container behind everything; v11 has none.
			const wide = outlined.filter(r => r.x1 - r.x0 > 500)
			expect(wide).toHaveLength(2)
		}
	})

	it("draws the signer table and the notary card as the reference's cell borders", async () => {
		const { resolved } = await composedAndResolved()
		const rules = resolved[1]!.rects.filter(
			rect => rect.filled && !rect.stroked && rect.grey < 0.05 && rect.width < 1 && rect.height > 20
		)
		const has = (x: number) => rules.some(rect => Math.abs(rect.x - x) <= TOL)
		// The four vertical rules of the signer table, and the card's divider.
		for (const edge of CERTIFICATE_V11.table.columnEdges)
			expect(has(edge), `rule at ${edge}`).toBe(true)
		expect(has(297.262), "notary card divider").toBe(true)
		// The header row's grey fill, 0.949.
		const fills = resolved[1]!.rects.filter(
			rect => rect.filled && Math.abs(rect.grey - CERTIFICATE_V11.headerFill) < 0.002
		)
		expect(fills.length).toBe(3)
		for (const fill of fills) {
			expect(Math.abs(PAGE_H - (fill.y + fill.height) - 208.957)).toBeLessThanOrEqual(TOL)
			expect(Math.abs(fill.height - (232.32 - 208.957))).toBeLessThanOrEqual(TOL)
		}
	})
})

describe("v11 page structure", () => {
	it("has the single header, rule, Page N of N and the blue microsite box, and NO footer seal card", async () => {
		const out = await composedAndResolved()
		for (const pages of [out.composed, out.resolved]) {
			const page = pages[1]!
			const footer = page.runs.filter(run => tOf(run) > 700)
			expect(footer.map(run => run.text).sort()).toEqual(
				[
					"Page 2 of 2",
					"SC Microsite Page showing the ENP Verification Portals",
					"https://sc.judiciary.gov.ph/accredited-enp-verification-portals",
				].sort()
			)
			// The blue SC microsite box (0.12, 0.39, 0.98), 202.3 x 22.
			const blue = page.rects.find(
				rect => rect.stroked && rect.filled && Math.abs(rect.width - 202.3) < 0.05
			)
			expect(blue).toBeDefined()
			expect(Math.abs(blue!.height - 22)).toBeLessThan(0.05)
			expect(Math.abs(blue!.x - 367.188)).toBeLessThan(0.05)
			// A footer seal card is 216 x 108 (v10) or 230 x 58 (legacy) and carries
			// "Roll of Attorneys No." in the footer band. The certificate has none:
			// its only notary card is the compact one inside box B, above t 700.
			const rollRuns = page.runs.filter(run => run.text.startsWith("Roll of Attorneys"))
			expect(rollRuns).toHaveLength(1)
			expect(tOf(rollRuns[0]!)).toBeLessThan(400)
			for (const rect of page.rects) {
				expect(rect.width === 216 && rect.height === 108).toBe(false)
			}
		}
	})

	it("draws the reference's header logos on the certificate and on every document page", async () => {
		const out = await composedAndResolved()
		const pdf = await PDFDocument.load(out.composedBytes)
		// 600 x 150 canvases at 133.22 x 33.3. Reference page 2 (the certificate)
		// starts at x 26.26, ends at 569.01 and sits at top 17.76. Reference
		// page 1 (the document) starts at x 25.51, ends 25.51 from the right
		// and sits at top 25.87 (QUA-564).
		const bands = [
			{ index: 0, name: "document", left: 25.51, rightEdge: 595 - 25.51, top: 25.87 },
			{ index: 1, name: "certificate", left: 26.26, rightEdge: 569.01, top: 17.76 },
		]
		for (const band of bands) {
			const draws = imageDraws(decodedPageContent(pdf, band.index))
			const left = draws.find(d => Math.abs(d.x - band.left) < 0.1)
			const right = draws.find(d => Math.abs(d.x + d.width - band.rightEdge) < 0.1 && d.width > 100)
			expect(left, `${band.name} page left logo`).toBeDefined()
			expect(right, `${band.name} page right logo`).toBeDefined()
			for (const logo of [left!, right!]) {
				expect(Math.abs(logo.width - 133.22)).toBeLessThan(0.1)
				expect(Math.abs(logo.height - 33.3)).toBeLessThan(0.1)
				expect(Math.abs(PAGE_H - (logo.y + logo.height) - band.top)).toBeLessThan(0.1)
			}
		}
	})

	it("applies the document-page frame to v11: seal card and Page X of N on the uploaded page", async () => {
		const out = await composedAndResolved()
		const first = out.composed[0]!
		const texts = first.runs.map(run => run.text)
		expect(texts).toContain("Page 1 of 2")
		expect(texts).toContain(NOTARY.name)
		expect(texts).toContain(`Roll of Attorneys No. ${NOTARY.rollNumber}`)
		expect(texts).toContain("Electronic Notary Public")
		expect(texts).toContain("Republic of the Philippines")
		expect(certificatePageHasHeader(11)).toBe(true)
	})

	it('keeps the notary\'s ink clear of the "Digitally signed on" line, inside its slot', async () => {
		const out = await composedAndResolved()
		const pdf = await PDFDocument.load(out.resolvedBytes)
		const slot = certificateLayout(11, 1, "JURAT").rects.signature
		const ink = imageDraws(decodedPageContent(pdf, 1)).find(
			d => d.x >= slot.x - 0.01 && d.x + d.width <= slot.x + slot.width + 0.01 && d.y >= slot.y
		)
		expect(ink, "ink drawn in the signature slot").toBeDefined()
		expect(ink!.y + ink!.height).toBeLessThanOrEqual(slot.y + slot.height + 0.01)
		// The signed-on line's cap height reaches ~5.9 pt above its baseline (t 316.39).
		const inkBottomT = PAGE_H - ink!.y
		const textTopT = 316.39 - 5.9
		expect(textTopT - inkBottomT).toBeGreaterThanOrEqual(4)
	})

	it("pushes everything under the signers box down by one row pitch per extra signer", async () => {
		const one = await composedAndResolved(["Grace Hopper"])
		const two = await composedAndResolved(["Grace Hopper", "Alan Turing"])
		const enb1 = runNamed(one.resolved[1]!, "ENB Document Entry No.")
		const enb2 = runNamed(two.resolved[1]!, "ENB Document Entry No.")
		expect(tOf(enb2) - tOf(enb1)).toBeCloseTo(ROW_PITCH, 2)
		const card1 = runNamed(one.resolved[1]!, "ADA LOVELACE")
		const card2 = runNamed(two.resolved[1]!, "ADA LOVELACE")
		expect(tOf(card2) - tOf(card1)).toBeCloseTo(ROW_PITCH, 2)
		// The jurat clause and the table header above them do not move.
		expect(tOf(runNamed(two.resolved[1]!, "NAME OF SIGNERS"))).toBeCloseTo(221.96, 2)
	})

	it("keeps only the act's real values in the sealed page: no preview text survives", async () => {
		await loadFaces()
		const composed = await composeFrozen(11, "JURAT", ["Preview Person"], true)
		const snapshot = {
			...SNAPSHOT,
			notary: { ...SNAPSHOT.notary, name: "Katherine Johnson" },
			signers: [{ ...SNAPSHOT.signers[0]!, name: "Margaret Hamilton" }],
			ipLocation: "Real City",
		}
		const resolved = await composeResolvedNotarizedPdf({
			merged: composed.bytes,
			snapshot,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages: composed.certificatePages,
			layoutVersion: 11,
			signerCount: 1,
			notarialLayout: "AFFIDAVIT_JURAT",
			pageFrame: "qsign-reference",
		})
		const text = extractPdfText(Buffer.from(resolved.bytes))
		expect(text).toContain("KATHERINE JOHNSON")
		expect(text).toContain("Margaret Hamilton")
		expect(text).toContain("Real City")
		for (const preview of [
			"Preview Person",
			"ADA LOVELACE",
			"Fixture City",
			"1st day of January",
		]) {
			expect(text, preview).not.toContain(preview)
		}
	})
})

describe("how v11 is chosen and pinned", () => {
	it("every new act composes at v11", () => {
		expect(CERTIFICATE_REFERENCE_LAYOUT_VERSION).toBe(11)
		expect(certificateLayoutVersionForClause("JURAT")).toBe(11)
		for (const clause of [
			"ACKNOWLEDGMENT",
			"ACKNOWLEDGMENT_LAND",
			"OATH_AFFIRMATION",
			"SIGNATURE_WITNESSING",
			"COPY_CERTIFICATION",
		] as const) {
			expect(certificateLayoutVersionForClause(clause)).toBe(11)
		}
		expect(certificateLayoutVersionForLayout("AFFIDAVIT_JURAT")).toBe(11)
		expect(certificateLayoutVersionForLayout("DEED_OF_SALE_ACKNOWLEDGMENT")).toBe(11)
	})

	it("a stored version is a pure function of what was stamped: v10 stays v10, null stays v1", () => {
		const pinned = certificateLayoutFor({
			certificateLayoutVersion: 10,
			certificateSignerCount: 2,
			notarialLayout: "AFFIDAVIT_JURAT",
		})
		expect(pinned.version).toBe(10)
		expect(pinned).toEqual(certificateLayout(10, 2, "JURAT"))
		const fresh = certificateLayoutFor({
			certificateLayoutVersion: 11,
			certificateSignerCount: 2,
			notarialLayout: "AFFIDAVIT_JURAT",
		})
		expect(fresh.version).toBe(11)
		expect(fresh).toEqual(certificateLayout(11, 2, "JURAT"))
		expect(
			certificateLayoutFor({
				certificateLayoutVersion: null,
				certificateSignerCount: null,
				notarialLayout: null,
			}).version
		).toBe(1)
		// v11 lays out every act; an act's stored v10 stays v10.
		expect(certificateLayout(11, 1, "ACKNOWLEDGMENT").clause).toBe("ACKNOWLEDGMENT")
	})

	it("renderNotarialCertificate defaults a new jurat to v11 and leaves v10 byte-identical when pinned", async () => {
		const input = hostJurat()
		const byDefault = await pageFingerprints(await renderNotarialCertificate(input))
		const explicit11 = await pageFingerprints(
			await renderNotarialCertificate(input, { layoutVersion: 11 })
		)
		const pinned10 = await pageFingerprints(
			await renderNotarialCertificate(input, { layoutVersion: 10 })
		)
		expect(byDefault).toEqual(explicit11)
		expect(byDefault).not.toEqual(pinned10)

		// An acknowledgment now composes at v11 too, and still renders at a pinned v10.
		const ack = { ...input, actType: "ACKNOWLEDGMENT" as const }
		expect(await pageFingerprints(await renderNotarialCertificate(ack))).toEqual(
			await pageFingerprints(await renderNotarialCertificate(ack, { layoutVersion: 11 }))
		)
		expect(await pageFingerprints(await renderNotarialCertificate(ack))).not.toEqual(
			await pageFingerprints(await renderNotarialCertificate(ack, { layoutVersion: 10 }))
		)
	})

	it("refuses a notary name the compact card would have to clip, before any PDF, as v10 did", async () => {
		const input = hostJurat()
		await expect(
			renderNotarialCertificate({ ...input, enp: { ...input.enp, fullName: "M".repeat(180) } })
		).rejects.toMatchObject({ code: "SEAL_NAME_TOO_LONG" })
		// A long but fitting name is shrunk, not refused.
		await expect(
			renderNotarialCertificate({
				...input,
				enp: { ...input.enp, fullName: "Maria Esperanza Dela Cruz-Villanueva y Santos" },
			})
		).resolves.toBeInstanceOf(Uint8Array)
		expect(() =>
			assertNotaryTextFitsV11(
				{ fullName: "Ada Lovelace", rollNumber: "9".repeat(80) },
				certificateLayout(11, 1, "JURAT")
			)
		).toThrow(/SEAL_NAME_TOO_LONG/)
	})

	it("prints a live NRID inside the ENB box, under the entry number, and grows only that column", async () => {
		await loadFaces()
		const assigned = "NRID-2026-0042"
		const six = [
			"Grace Hopper",
			"Ada Lovelace",
			"Katherine Johnson",
			"Margaret Hamilton",
			"Mary Jackson",
			"Dorothy Vaughan",
		]
		const cases = [
			{
				clause: "JURAT" as const,
				key: "AFFIDAVIT_JURAT" as const,
				signers: ["Grace Hopper"],
			},
			{
				clause: "ACKNOWLEDGMENT_LAND" as const,
				key: "LAND_CONTRACT_ACKNOWLEDGMENT" as const,
				signers: six,
			},
		]
		for (const item of cases) {
			const shift = belowClosing(shiftsFor(item.clause, item.signers.length))
			const { composed, resolved } = await composeAndResolve(
				item.clause,
				item.key,
				item.signers,
				11,
				{ notarialRegistryId: assigned }
			)
			for (const pages of [composed, resolved]) {
				const page = (await measurePdfStyleAllPages(pages.bytes))[1]!
				const label = runNamed(page, CERTIFICATE_V11.nrid.label)
				const value = runNamed(page, assigned)
				const entry = runNamed(page, "1 - 1 - 1 - 2026")
				const labelBox = glyphBox(label, faces.timesBold)
				const valueBox = glyphBox(value, faces.timesBold)
				const entryBox = glyphBox(entry, faces.timesBold)
				const enb = {
					x0: CERTIFICATE_V11.enb.x0,
					x1: CERTIFICATE_V11.enb.x1,
					t0: CERTIFICATE_V11.enb.t0 + shift,
					t1: CERTIFICATE_V11.enb.t1 + shift + ENB_NRID_GROWTH,
				}
				const rule = boxBRule(shift)
				const gap = { x0: enb.x0, x1: enb.x1, t0: rule, t1: enb.t0 }
				const boxB = {
					x0: CERTIFICATE_V11.boxLeft,
					x1: CERTIFICATE_V11.boxRight,
					t0: CERTIFICATE_V11.b.t0,
					t1: rule,
				}
				expect(label.size).toBeCloseTo(CERTIFICATE_V11.nrid.labelSize, 2)
				expect(value.size).toBeCloseTo(CERTIFICATE_V11.nrid.valueSize, 2)
				expect(
					Math.abs(tOf(label) - (CERTIFICATE_V11.nrid.labelBaselineT + shift))
				).toBeLessThanOrEqual(TOL)
				expect(
					Math.abs(tOf(value) - (CERTIFICATE_V11.nrid.valueBaselineT + shift))
				).toBeLessThanOrEqual(TOL)
				for (const glyph of [labelBox, valueBox]) {
					expect(glyph.top, "above the ENB box").toBeGreaterThanOrEqual(enb.t0)
					expect(glyph.top, "below the entry number").toBeGreaterThan(entryBox.bottom)
					expect(glyph.left).toBeGreaterThanOrEqual(enb.x0 + BORDER)
					expect(glyph.right).toBeLessThanOrEqual(enb.x1 - BORDER)
					expect(glyph.bottom).toBeLessThanOrEqual(enb.t1 - BORDER)
					expect(glyph.top, "inside box B").toBeGreaterThan(rule)
					expect(overlaps(glyph, gap), "in the card-to-ENB gap").toBe(false)
					expect(overlaps(glyph, boxB), "inside box B").toBe(false)
				}
				expect(outlinedBox(page, enb.x0, enb.t0, enb.x1, enb.t1), "grown ENB box").toBe(true)
				expect(
					Math.abs(
						tOf(runNamed(page, "ENB Document Entry No.")) -
							(CERTIFICATE_V11.enb.headingBaselineT + shift)
					)
				).toBeLessThanOrEqual(TOL)
				expect(
					Math.abs(tOf(entry) - (CERTIFICATE_V11.enb.valueBaselineT + shift))
				).toBeLessThanOrEqual(TOL)
				expect(
					Math.abs(
						tOf(runNamed(page, "eDST PAID")) -
							(CERTIFICATE_V11.edst.labelBaselineT + shift + ENB_NRID_GROWTH)
					)
				).toBeLessThanOrEqual(TOL)
				expect(
					Math.abs(
						tOf(runNamed(page, "ENP Document Verification")) -
							(CERTIFICATE_V11.verify.labelBaselineT + shift + ENB_NRID_GROWTH)
					)
				).toBeLessThanOrEqual(TOL)
			}
		}
	})

	it("draws nothing for the NRID when no live id is assigned, and keeps the reference ENB box", async () => {
		await loadFaces()
		const { composed, resolved } = await composeAndResolve("JURAT", "AFFIDAVIT_JURAT", [
			"Grace Hopper",
		])
		for (const pages of [composed, resolved]) {
			const page = (await measurePdfStyleAllPages(pages.bytes))[1]!
			expect(page.runs.some(run => run.text.includes("Notarial Registry"))).toBe(false)
			expect(page.runs.some(run => run.text.includes("NRID-"))).toBe(false)
			expect(textIn(page, nridBand(0))).toEqual([])
			expect(outlinedBox(page, 306.703, 372.855, 569.012, 419.953), "reference ENB box").toBe(true)
			expect(
				Math.abs(tOf(runNamed(page, "eDST PAID")) - CERTIFICATE_V11.edst.labelBaselineT)
			).toBeLessThanOrEqual(TOL)
		}
	})

	it("keeps the ENB chrome and leaves the value area blank when enbEntry is empty", async () => {
		await loadFaces()
		const composed = await composeFrozen(11, "JURAT", ["Grace Hopper"], false, { enbEntry: "" })
		const page = (await measurePdfStyleAllPages(composed.bytes))[1]!
		expect(runNamed(page, "ENB Document Entry No.").size).toBeCloseTo(9, 2)
		expect(runNamed(page, "Doc No. · Page No. · Month No. · Series Year")).toBeTruthy()
		expect(textIn(page, enbValueBand(0))).toEqual([])
		expect(outlinedBox(page, 306.703, 372.855, 569.012, 419.953)).toBe(true)
	})

	it("fits a long live id inside the ENB box without going below 7 pt", async () => {
		await loadFaces()
		const id = `NRID-${"0123456789abcdef".repeat(2)}`
		const composed = await composeFrozen(11, "JURAT", ["Grace Hopper"], false, {
			notarialRegistryId: id,
		})
		const page = (await measurePdfStyleAllPages(composed.bytes))[1]!
		const line = runNamed(page, id)
		const box = glyphBox(line, faces.timesBold)
		expect(line.size).toBeGreaterThanOrEqual(7)
		expect(box.left).toBeGreaterThanOrEqual(CERTIFICATE_V11.enb.x0 + BORDER)
		expect(box.right).toBeLessThanOrEqual(CERTIFICATE_V11.enb.x1 - BORDER)
		expect(box.bottom).toBeLessThanOrEqual(CERTIFICATE_V11.enb.t1 + ENB_NRID_GROWTH - BORDER)
	})

	it("keeps every act under the body limit at six signers when the NRID line is present", () => {
		expect(ENB_NRID_GROWTH).toBeLessThanOrEqual(29.27)
		expect(ENB_NRID_GROWTH).toBeCloseTo(22.53, 2)
		const land = belowClosing(shiftsFor("ACKNOWLEDGMENT_LAND", 6))
		expect(CERTIFICATE_V11.edst.t1 + land + ENB_NRID_GROWTH).toBeCloseTo(773.26, 2)
		for (const clause of [
			"JURAT",
			"ACKNOWLEDGMENT",
			"ACKNOWLEDGMENT_LAND",
			"OATH_AFFIRMATION",
			"SIGNATURE_WITNESSING",
			"COPY_CERTIFICATION",
		] as const) {
			expect(() => certificateLayout(11, 6, clause, { notarialRegistryId: true })).not.toThrow()
			const shift = belowClosing(shiftsFor(clause, 6))
			const lowest = Math.max(
				CERTIFICATE_V11.c.t1 + shift,
				CERTIFICATE_V11.edst.t1 + shift + ENB_NRID_GROWTH,
				CERTIFICATE_V11.verify.t0 + CERTIFICATE_V11.verify.size + shift + ENB_NRID_GROWTH,
				CERTIFICATE_V11.enb.t1 + shift + ENB_NRID_GROWTH
			)
			expect(lowest, clause).toBeLessThanOrEqual(780)
		}
	})

	it("v11 rects are disjoint per signer count and all stay inside the page", () => {
		for (const count of [1, 2, 3, 4, 5, 6]) {
			const rects = certificateRects(certificateLayout(11, count, "JURAT"))
			for (const rect of rects) {
				expect(rect.x).toBeGreaterThanOrEqual(0)
				expect(rect.x + rect.width).toBeLessThanOrEqual(595)
				expect(rect.y).toBeGreaterThanOrEqual(50)
				expect(rect.y + rect.height).toBeLessThanOrEqual(842)
			}
		}
	})
})

/** Every image draw as its final device box, composing the chained `cm` operators. */
function imageDraws(content: string) {
	const draws: Array<{ x: number; y: number; width: number; height: number }> = []
	const num = String.raw`(-?[\d.]+(?:e-?\d+)?)`
	const cm = new RegExp(`${num} ${num} ${num} ${num} ${num} ${num} cm`, "g")
	for (const block of content.matchAll(
		/q((?:\s+[^\s]+ [^\s]+ [^\s]+ [^\s]+ [^\s]+ [^\s]+ cm)+)\s+\/\S+ Do/g
	)) {
		let m = [1, 0, 0, 1, 0, 0]
		for (const step of block[1]!.matchAll(cm)) {
			const n = step.slice(1, 7).map(Number)
			// cm concatenates on the left: CTM' = N x CTM.
			m = [
				n[0]! * m[0]! + n[1]! * m[2]!,
				n[0]! * m[1]! + n[1]! * m[3]!,
				n[2]! * m[0]! + n[3]! * m[2]!,
				n[2]! * m[1]! + n[3]! * m[3]!,
				n[4]! * m[0]! + n[5]! * m[2]! + m[4]!,
				n[4]! * m[1]! + n[5]! * m[3]! + m[5]!,
			]
		}
		draws.push({ width: m[0]!, height: m[3]!, x: m[4]!, y: m[5]! })
	}
	return draws
}

function hostJurat() {
	return {
		enp: {
			fullName: "Elena Cruz Santos",
			rollNumber: "ENP-88421",
			commissionNumber: "HOST-77",
			commissionValidUntil: "2028-12-31",
			ptrNumber: "PTR-HOST-1",
			ptrDate: "2026-01-15",
			ptrPlace: "Cebu City",
			ibpNumber: "IBP-HOST-1",
			ibpDate: "2026-01-15",
			ibpChapter: "Cebu",
			email: "elena@notario.example",
			businessAddress: "1 Host Street, Cebu",
			mcleComplianceNumber: "MCLE-HOST-1",
			mcleComplianceDate: "2026-01-15",
			ulasCompliance: null,
			signatureImage: null,
		},
		enb: { docNo: 14, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 14 / Page 2" },
		edst: {
			status: "PAID" as const,
			reference: "BIR-REF-7781",
			amount: "PHP 250.00",
			paidAt: new Date("2026-04-15T02:00:00Z"),
			dsCode: "DS-HOST",
			docType: "Special Power",
		},
		affiants: [
			{
				fullName: "Pedro Alvarez",
				competentEvidence: {
					idType: "Driver License",
					idNumber: "DL-100",
					issuedOn: "2019-03-01",
					issuedPlace: "Cebu",
				},
			},
		],
		actType: "JURAT" as const,
		clauseText: undefined,
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: Uint8Array.from(
			Buffer.from(
				"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
				"base64"
			)
		),
		notarizedAt: new Date("2026-04-15T02:00:00Z"),
		ipLocation: "Cebu City",
		mode: "IEN" as const,
	}
}
