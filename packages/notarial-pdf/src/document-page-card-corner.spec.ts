/**
 * QUA-567: the v11 document-page seal card sits in the bottom-right corner of
 * the VISIBLE page with an equal CARD_CORNER_MARGIN (6pt) right and bottom, for
 * every page box.
 *
 * The expected corners below are worked out by hand from the PDF rules, not
 * from the code under test: /Rotate turns the page clockwise when displayed, so
 * the displayed bottom-right corner is user space's bottom-right (0), top-right
 * (90), top-left (180) or bottom-left (270) of the effective box (CropBox, else
 * MediaBox). The card's border is stroked on a path inset by half its width, so
 * the stroke's outer edge is exactly the card's outer edge, 6pt from the page
 * edges, and a viewer that crops 1-2pt still shows the whole border.
 */
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import {
	CARD_CORNER_MARGIN,
	CARD_LABEL_GAP,
	MIN_CARD_SCALE,
	REFERENCE_FRAME,
	referenceCardBorderPath,
	referenceDocumentCard as referenceCardRaw,
	stampNotarialDocumentPages,
} from "./document-page-frame.js"
import { notarialFrameScale } from "./frame-geometry.js"
import { contentPieces, type UserRect } from "./frame-placement.js"
import { composeFrozen, NOTARY, SNAPSHOT, VERIFY } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages } from "./testing/pdf-style.js"

const COMMISSION_URL =
	"https://notario.example.test/verify/enp-commission?commission=FAKE-01&roll=10001"

type Box = { x: number; y: number; width: number; height: number }

type Case = {
	name: string
	media: [number, number]
	crop?: Box
	rotate?: 0 | 90 | 180 | 270
}

const HELV = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)

/** Right end of the centred 'Page 1 of 1' on a visible page of this size. */
function labelRightOf(width: number, height: number) {
	const size = REFERENCE_FRAME.labelSize * notarialFrameScale(width, height)
	return (width + HELV.widthOfTextAtSize("Page 1 of 1", size)) / 2
}

/** The card exactly as the stamper places it: beside the centred label. */
function referenceDocumentCard(width: number, height: number) {
	return referenceCardRaw(width, height, labelRightOf(width, height))
}

const CASES: Case[] = [
	{ name: "A4 portrait", media: [595, 842] },
	{ name: "A4 (595.28 x 841.89)", media: [595.28, 841.89] },
	{ name: "Letter", media: [612, 792] },
	{ name: "Legal", media: [612, 1008] },
	{ name: "A4 landscape", media: [842, 595] },
	{ name: "A5 420x595", media: [420, 595] },
	{ name: "300pt wide x 424", media: [300, 424] },
	{ name: "300pt wide x 600", media: [300, 600] },
	{ name: "300pt wide x 842", media: [300, 842] },
	{ name: "A4 rotated 90", media: [595, 842], rotate: 90 },
	{ name: "A4 rotated 180", media: [595, 842], rotate: 180 },
	{ name: "A4 rotated 270", media: [595, 842], rotate: 270 },
	{ name: "Letter landscape rotated 90", media: [792, 612], rotate: 90 },
	{
		name: "offset CropBox",
		media: [700, 900],
		crop: { x: 50, y: 40, width: 600, height: 840 },
	},
	{
		name: "offset CropBox, rotated 90",
		media: [700, 900],
		crop: { x: 50, y: 40, width: 600, height: 840 },
		rotate: 90,
	},
	{
		name: "offset CropBox, rotated 270",
		media: [700, 900],
		crop: { x: 50, y: 40, width: 600, height: 840 },
		rotate: 270,
	},
]

async function stampOne(
	spec: Case,
	options: { ink?: (page: ReturnType<PDFDocument["addPage"]>) => void; layoutVersion?: number } = {}
) {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage(spec.media)
	if (spec.crop) page.setCropBox(spec.crop.x, spec.crop.y, spec.crop.width, spec.crop.height)
	if (spec.rotate) page.setRotation(degrees(spec.rotate))
	options.ink?.(page)
	const skips = await stampNotarialDocumentPages(pdf, {
		layoutVersion: options.layoutVersion ?? 11,
		notary: NOTARY,
		commissionUrl: COMMISSION_URL,
		totalPages: 1,
		certificatePages: 0,
	})
	return { pdf, page, skips }
}

/** The effective box, and the displayed size, of a case. */
function effective(spec: Case) {
	const box = spec.crop ?? { x: 0, y: 0, width: spec.media[0], height: spec.media[1] }
	const swapped = spec.rotate === 90 || spec.rotate === 270
	return {
		box,
		visualWidth: swapped ? box.height : box.width,
		visualHeight: swapped ? box.width : box.height,
	}
}

/** The card's border path in user space: the painted rect nearest its size. */
function borderPiece(page: ReturnType<PDFDocument["addPage"]>, spec: Case): UserRect {
	const { visualWidth, visualHeight } = effective(spec)
	const card = referenceDocumentCard(visualWidth, visualHeight)!
	const path = referenceCardBorderPath(card)
	const swapped = spec.rotate === 90 || spec.rotate === 270
	const want = swapped ? [path.height, path.width] : [path.width, path.height]
	const found = contentPieces(page).filter(
		piece => Math.abs(piece.width - want[0]!) < 0.01 && Math.abs(piece.height - want[1]!) < 0.01
	)
	expect(found, "the card border is painted exactly once").toHaveLength(1)
	return found[0]!
}

describe("seal card is 6pt in from the visible bottom-right corner (QUA-567)", () => {
	it.each(CASES)("$name: border path inset 6pt + half a stroke from the page edges", async spec => {
		const { page, skips } = await stampOne(spec)
		expect(skips).toEqual([])
		const { box, visualWidth, visualHeight } = effective(spec)
		// The card's own scale: page scale, or smaller on a narrow page.
		const used = referenceDocumentCard(visualWidth, visualHeight)!.width / REFERENCE_FRAME.cardWidth
		const half = (REFERENCE_FRAME.cardBorder * used) / 2 + CARD_CORNER_MARGIN
		const piece = borderPiece(page, spec)
		const right = piece.x + piece.width
		const top = piece.y + piece.height
		const rotation = spec.rotate ?? 0
		const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
		if (rotation === 0) {
			expect(near(right, box.x + box.width - half), "right edge").toBe(true)
			expect(near(piece.y, box.y + half), "bottom edge").toBe(true)
		} else if (rotation === 90) {
			expect(near(right, box.x + box.width - half), "user right = displayed bottom").toBe(true)
			expect(near(top, box.y + box.height - half), "user top = displayed right").toBe(true)
		} else if (rotation === 180) {
			expect(near(piece.x, box.x + half), "user left = displayed right").toBe(true)
			expect(near(top, box.y + box.height - half), "user top = displayed bottom").toBe(true)
		} else {
			expect(near(piece.x, box.x + half), "user left = displayed bottom").toBe(true)
			expect(near(piece.y, box.y + half), "user bottom = displayed right").toBe(true)
		}
	})

	it.each(CASES)(
		"$name: outer card is the reference card at the page scale, or smaller only to clear the label",
		async spec => {
			const { visualWidth, visualHeight } = effective(spec)
			const card = referenceDocumentCard(visualWidth, visualHeight)!
			const scale = notarialFrameScale(visualWidth, visualHeight)
			const used = card.width / REFERENCE_FRAME.cardWidth
			expect(used).toBeLessThanOrEqual(scale + 1e-9)
			expect(used).toBeGreaterThanOrEqual(MIN_CARD_SCALE)
			// Same aspect as the reference card at any scale.
			expect(card.height).toBeCloseTo(REFERENCE_FRAME.cardHeight * used, 9)
			// Shrunk only when the label would otherwise be touched.
			const unshrunkX = visualWidth - 6 - REFERENCE_FRAME.cardWidth * scale
			if (unshrunkX >= labelRightOf(visualWidth, visualHeight) + CARD_LABEL_GAP) {
				expect(used).toBeCloseTo(scale, 9)
			}
			// Equal 6pt margin: right edge 6 in from the page width, bottom 6 up.
			expect(card.x + card.width).toBeCloseTo(visualWidth - 6, 9)
			expect(card.y).toBe(6)
		}
	)

	it("the margin is one named constant, 6pt, equal right and bottom, unscaled, for every case", () => {
		expect(CARD_CORNER_MARGIN).toBe(6)
		expect(REFERENCE_FRAME.cardRight).toBe(CARD_CORNER_MARGIN)
		expect(REFERENCE_FRAME.cardBottom).toBe(CARD_CORNER_MARGIN)
		for (const spec of CASES) {
			const { visualWidth, visualHeight } = effective(spec)
			const card = referenceDocumentCard(visualWidth, visualHeight)!
			expect(visualWidth - (card.x + card.width)).toBeCloseTo(CARD_CORNER_MARGIN, 9)
			expect(card.y).toBeCloseTo(CARD_CORNER_MARGIN, 9)
		}
	})

	it("the card never touches the label: they are apart on every case", async () => {
		for (const spec of CASES) {
			const { visualWidth, visualHeight } = effective(spec)
			const card = referenceDocumentCard(visualWidth, visualHeight)!
			const labelRight = labelRightOf(visualWidth, visualHeight)
			expect(card.x, spec.name).toBeGreaterThanOrEqual(labelRight + CARD_LABEL_GAP - 1e-9)
		}
	})

	it("the stroke is fully visible: its outer edge is the card edge, 6pt in, and a 2pt crop leaves it whole", async () => {
		const scale = 1
		const card = referenceDocumentCard(595, 842)!
		const path = referenceCardBorderPath(card)
		expect(path.borderWidth).toBeCloseTo(REFERENCE_FRAME.cardBorder * scale, 9)
		const half = path.borderWidth / 2
		// Outer edge of the stroke = path edge + half the width.
		expect(path.x + path.width + half).toBeCloseTo(595 - 6, 9)
		expect(path.y - half).toBeCloseTo(6, 9)
		// A viewer cropping up to 2pt off the page edge still shows all of it.
		expect(595 - (path.x + path.width + half)).toBeGreaterThan(2)
		expect(path.y - half).toBeGreaterThan(2)
		expect(path.x - half).toBeCloseTo(card.x, 9)
		expect(path.y + path.height + half).toBeCloseTo(card.y + card.height, 9)
		// A path on the edge itself would lose half the stroke.
		expect(path.x + path.width).toBeLessThan(595)
		expect(path.y).toBeGreaterThan(0)
	})

	it("the contents sit inside the outer card, so the seal and QR are not pushed off the corner", async () => {
		const { page } = await stampOne(CASES[0]!)
		const card = referenceDocumentCard(595, 842)!
		const inside = contentPieces(page).filter(
			piece =>
				piece.x >= card.x - 0.01 &&
				piece.y >= card.y - 0.01 &&
				piece.x + piece.width <= card.x + card.width + 0.01 &&
				piece.y + piece.height <= card.y + card.height + 0.01
		)
		// Border, seal, QR modules and name/lines are all inside.
		expect(inside.length).toBeGreaterThan(50)
		for (const piece of contentPieces(page)) {
			expect(piece.x + piece.width).toBeLessThanOrEqual(595 + 0.01)
			expect(piece.y).toBeGreaterThanOrEqual(-0.01)
		}
		// Nothing from the card sits in the 6pt margin strip.
		for (const piece of inside) {
			expect(piece.x + piece.width).toBeLessThanOrEqual(595 - 6 + 0.01)
			expect(piece.y).toBeGreaterThanOrEqual(6 - 0.01)
		}
	})
})

describe("Page X of N is where it was (QUA-567)", () => {
	it.each([
		["A4", [595, 842]],
		["Letter", [612, 792]],
		["landscape", [842, 595]],
	] as const)("%s: centred, baseline 36 x scale", async (_name, size) => {
		const spec: Case = { name: "p", media: [size[0], size[1]] }
		const { pdf } = await stampOne(spec)
		const pages = await measurePdfStyleAllPages(await pdf.save())
		const run = pages[0]!.runs.find(r => r.text === "Page 1 of 1")!
		expect(run).toBeDefined()
		const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
		const scale = notarialFrameScale(size[0], size[1])
		const labelWidth = font.widthOfTextAtSize("Page 1 of 1", REFERENCE_FRAME.labelSize * scale)
		expect(run.x).toBeCloseTo((size[0] - labelWidth) / 2, 3)
		expect(run.y).toBeCloseTo(REFERENCE_FRAME.labelBaseline * scale, 3)
	})
})

describe("corner ink skips the card, checked against the NEW rect (QUA-567)", () => {
	const ink = (x: number, y: number) => (page: ReturnType<PDFDocument["addPage"]>) =>
		page.drawRectangle({ x, y, width: 6, height: 6, color: rgb(0, 0, 0) })

	it("ink in the new card rect, outside the old card position, skips the footer and draws no card", async () => {
		// The old card sat x 355.9-570.4, y 50.5-110. The new one is x 380.5-589,
		// y 6-65.5; (580, 10) is inside the new one and nowhere near the old.
		const { skips, page } = await stampOne(CASES[0]!, { ink: ink(580, 10) })
		expect(skips.map(skip => skip.part)).toEqual(["footer"])
		expect(skips[0]!.reason).toContain("seal card would cover document content")
		const want = referenceCardBorderPath(referenceDocumentCard(595, 842)!)
		expect(
			contentPieces(page).some(
				piece =>
					Math.abs(piece.width - want.width) < 0.01 && Math.abs(piece.height - want.height) < 0.01
			)
		).toBe(false)
	})

	it("ink in the 6pt margin strip, outside the card rect, does not skip it", async () => {
		// x 590-596 and y 0-6 are outside the card (x <= 589, y >= 6).
		const right = await stampOne(CASES[0]!, { ink: ink(590, 30) })
		expect(right.skips).toEqual([])
		const bottom = await stampOne(CASES[0]!, { ink: ink(500, 0) })
		expect(bottom.skips).toEqual([])
		// One point inside the rect does.
		const inside = await stampOne(CASES[0]!, { ink: ink(584, 30) })
		expect(inside.skips.map(skip => skip.part)).toEqual(["footer"])
	})

	it("ink only where the old card was no longer blocks it", async () => {
		const { skips } = await stampOne(CASES[0]!, { ink: ink(400, 90) })
		expect(skips).toEqual([])
	})

	it("ink at the visible corner of a rotated page skips too", async () => {
		// Rotated 90: the displayed bottom-right is user top-right. The card is
		// user x 529.5-589, y 621.5-836.
		const rotated = CASES.find(c => c.name === "A4 rotated 90")!
		const { skips } = await stampOne(rotated, { ink: ink(580, 826) })
		expect(skips.map(skip => skip.part)).toEqual(["footer"])
		const clear = await stampOne(rotated, { ink: ink(585, 3) })
		expect(clear.skips).toEqual([])
	})

	it("ink at the corner of an offset CropBox skips; ink outside the CropBox does not matter", async () => {
		const spec = CASES.find(c => c.name === "offset CropBox")!
		const corner = await stampOne(spec, { ink: ink(630, 50) })
		expect(corner.skips.map(skip => skip.part)).toEqual(["footer"])
		const outside = await stampOne(spec, { ink: ink(5, 5) })
		expect(outside.skips).toEqual([])
	})
})

describe("a page too narrow for the card at MIN_CARD_SCALE beside the label (QUA-567)", () => {
	it("skips the card, names the reason, and still draws the label centred", async () => {
		const spec: Case = { name: "narrow", media: [200, 842] }
		expect(referenceDocumentCard(200, 842)).toBeNull()
		const { pdf, skips } = await stampOne(spec)
		const footer = skips.filter(skip => skip.part === "footer")
		expect(footer).toHaveLength(1)
		expect(footer[0]!.reason).toContain("cannot hold")
		const pages = await measurePdfStyleAllPages(await pdf.save())
		expect(pages[0]!.runs.some(r => r.text === "Page 1 of 1")).toBe(true)
	})
})

/**
 * AC1 + AC2 on the two sizes QA named: a 300pt-wide page, where the label used
 * to overlap the card by 10.8pt, and A5. Measured from the stamped PDF itself:
 * the painted border and the painted label, not from the placement helper.
 */
describe("equal gaps, no label overlap, border inside the page: 300pt wide and A5 (QUA-567)", () => {
	const SIZES: Case[] = [
		{ name: "300pt wide x 424", media: [300, 424] },
		{ name: "300pt wide x 600", media: [300, 600] },
		{ name: "300pt wide x 842", media: [300, 842] },
		{ name: "A5 420x595", media: [420, 595] },
	]

	it.each(SIZES)("$name", async spec => {
		const [width, height] = spec.media
		const { pdf, page, skips } = await stampOne(spec)
		expect(skips).toEqual([])

		const card = referenceDocumentCard(width, height)!
		const path = referenceCardBorderPath(card)
		const border = contentPieces(page).filter(
			piece =>
				Math.abs(piece.width - path.width) < 0.01 && Math.abs(piece.height - path.height) < 0.01
		)
		expect(border).toHaveLength(1)
		const b = border[0]!
		// The painted outer edge of the stroke.
		const outer = {
			x: b.x - path.borderWidth / 2,
			y: b.y - path.borderWidth / 2,
			width: b.width + path.borderWidth,
			height: b.height + path.borderWidth,
		}

		// AC1: right and bottom gaps equal within 0.5pt, each about 6pt.
		const rightGap = width - (outer.x + outer.width)
		const bottomGap = outer.y
		expect(Math.abs(rightGap - bottomGap)).toBeLessThanOrEqual(0.5)
		expect(rightGap).toBeGreaterThan(5.5)
		expect(rightGap).toBeLessThan(6.5)
		expect(bottomGap).toBeGreaterThan(5.5)
		expect(bottomGap).toBeLessThan(6.5)

		// Border inside the page: all four sides, including the stroke width.
		expect(outer.x).toBeGreaterThan(0)
		expect(outer.y).toBeGreaterThan(0)
		expect(outer.x + outer.width).toBeLessThan(width)
		expect(outer.y + outer.height).toBeLessThan(height)
		expect(b.x).toBeGreaterThan(0)
		expect(b.y).toBeGreaterThan(0)

		// AC2: the painted label is centred and its bbox does not touch the card's.
		const runs = (await measurePdfStyleAllPages(await pdf.save()))[0]!.runs
		const run = runs.find(r => r.text === "Page 1 of 1")!
		expect(run).toBeDefined()
		const scale = notarialFrameScale(width, height)
		const size = REFERENCE_FRAME.labelSize * scale
		const labelWidth = HELV.widthOfTextAtSize("Page 1 of 1", size)
		expect(run.x).toBeCloseTo((width - labelWidth) / 2, 3)
		expect(run.y).toBeCloseTo(REFERENCE_FRAME.labelBaseline * scale, 3)
		const label = { x: run.x, y: run.y, width: labelWidth, height: size }
		const overlapX =
			Math.min(label.x + label.width, outer.x + outer.width) - Math.max(label.x, outer.x)
		const overlapY =
			Math.min(label.y + label.height, outer.y + outer.height) - Math.max(label.y, outer.y)
		expect(Math.max(0, overlapX) * Math.max(0, overlapY)).toBe(0)
		expect(outer.x - (label.x + label.width)).toBeGreaterThanOrEqual(CARD_LABEL_GAP - 1e-6)
	})

	it("300pt wide: the card shrank below the page scale to clear the label, and stays at or above the floor", () => {
		const card = referenceDocumentCard(300, 424)!
		const used = card.width / REFERENCE_FRAME.cardWidth
		expect(used).toBeLessThan(notarialFrameScale(300, 424))
		expect(used).toBeGreaterThanOrEqual(MIN_CARD_SCALE)
	})

	it("A5: the card is the full page-scale card, nothing shrunk", () => {
		const card = referenceDocumentCard(420, 595)!
		expect(card.width / REFERENCE_FRAME.cardWidth).toBeCloseTo(notarialFrameScale(420, 595), 9)
	})
})

describe("v10 and v9 are unchanged (QUA-567)", () => {
	it.each([10, 9])("v%i stamps nothing, so no card at any corner", async version => {
		const { page, skips } = await stampOne(CASES[0]!, { layoutVersion: version })
		expect(skips).toEqual([])
		expect(contentPieces(page)).toHaveLength(0)
	})
})

describe("the plot preview and the sealed package place the card identically (QUA-567)", () => {
	// The backdrop (preview) stamps the composed template; the sealed package
	// resolves the act and then stamps. Both call stampNotarialDocumentPages on
	// the same page, so the card must land on the same rectangle.
	it("backdrop and sealed document page 1 carry the card at the same rectangle", async () => {
		const backdrop = await composeFrozen(11, "JURAT", ["Grace Hopper"], true)
		const bare = await composeFrozen(11, "JURAT", ["Grace Hopper"], false)
		const resolved = await composeResolvedNotarizedPdf({
			merged: bare.bytes,
			snapshot: SNAPSHOT,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages: bare.certificatePages,
			layoutVersion: 11,
			signerCount: 1,
			notarialLayout: "AFFIDAVIT_JURAT",
			pageFrame: "qsign-reference",
		})
		const sealed = await PDFDocument.load(resolved.bytes)
		await stampNotarialDocumentPages(sealed, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: sealed.getPageCount(),
			certificatePages: bare.certificatePages,
		})
		const preview = await PDFDocument.load(backdrop.bytes)
		const card = referenceDocumentCard(595, 842)!
		const path = referenceCardBorderPath(card)
		const find = (pdf: PDFDocument) =>
			contentPieces(pdf.getPage(0)).filter(
				piece =>
					Math.abs(piece.width - path.width) < 0.01 && Math.abs(piece.height - path.height) < 0.01
			)
		const a = find(preview)
		const b = find(sealed)
		expect(a).toHaveLength(1)
		expect(b).toHaveLength(1)
		expect(a[0]!.x).toBeCloseTo(b[0]!.x, 6)
		expect(a[0]!.y).toBeCloseTo(b[0]!.y, 6)
		expect(a[0]!.x + a[0]!.width + path.borderWidth / 2).toBeCloseTo(595 - 6, 6)
		expect(a[0]!.y - path.borderWidth / 2).toBeCloseTo(6, 6)
	})
})
