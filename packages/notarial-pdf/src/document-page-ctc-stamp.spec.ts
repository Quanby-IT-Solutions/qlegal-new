/**
 * RON-236: each copied page of a Certified True Copy (the preframed pages) gets a small
 * "CERTIFIED TRUE COPY" stamp and the ENP's signature beside its own seal card: below it when
 * there is room, else directly above it (the default card sits in the bottom-right corner). The
 * certificate page and every non-CTC page are left exactly as before.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	CTC_COPY_STAMP_FRAME,
	ctcCopyStampBox,
	describeFrameSkips,
	enpCommissionVerifyUrl,
	REFERENCE_FRAME,
	referenceDocumentCard,
	stampNotarialDocumentPages,
	type DocumentPageStamp,
} from "./document-page-frame.js"
import { decodedPageContent } from "./testing/certificate-fixtures.js"
import { measurePdfStyle } from "./testing/pdf-style.js"
import { solidPngDataUrl } from "./testing/solid-png.js"

const NOTARY = { name: "Ada Lovelace", rollNumber: "10001" }
const COMMISSION_URL = enpCommissionVerifyUrl(
	"https://verify.example.test/doc/FAKE-100",
	"FAKE-01",
	NOTARY.rollNumber
)
const A4: [number, number] = [595.92, 842.88]
const SIGNATURE = solidPngDataUrl(300, 100)

async function stamped(extra: Partial<DocumentPageStamp> = {}, size: [number, number] = A4) {
	const pdf = await PDFDocument.create({ updateMetadata: false })
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const label of ["Body 1", "Body 2", "Certificate"]) {
		const page = pdf.addPage(size)
		page.drawText(label, { x: 10, y: size[1] / 2, size: 8, font, color: rgb(0, 0, 0) })
	}
	const skips = await stampNotarialDocumentPages(pdf, {
		layoutVersion: 11,
		notary: NOTARY,
		commissionUrl: COMMISSION_URL,
		totalPages: pdf.getPageCount(),
		certificatePages: 1,
		...extra,
	})
	const bytes = await pdf.save({ useObjectStreams: false })
	return { bytes, skips, pdf: await PDFDocument.load(bytes, { updateMetadata: false }) }
}

type Box = { x: number; y: number; width: number; height: number }
type Matrix = [number, number, number, number, number, number]

/** Every image drawn on a page, from the `cm` operators of its `q ... /Img Do Q` block. */
function drawnImages(content: string): Box[] {
	const found: Box[] = []
	const cm = /(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) cm/g
	for (const block of content.matchAll(/q\s([^q]*?)\/(\S+) Do/g)) {
		let m: Matrix = [1, 0, 0, 1, 0, 0]
		for (const op of block[1]!.matchAll(cm)) {
			const [a, b, c, d, e, f] = op.slice(1, 7).map(Number) as Matrix
			m = [
				a * m[0] + b * m[2],
				a * m[1] + b * m[3],
				c * m[0] + d * m[2],
				c * m[1] + d * m[3],
				e * m[0] + f * m[2] + m[4],
				e * m[1] + f * m[3] + m[5],
			]
		}
		found.push({ x: m[4], y: m[5], width: m[0], height: m[3] })
	}
	return found
}

async function stampText(bytes: Uint8Array, pageIndex: number) {
	const { runs } = await measurePdfStyle(bytes, pageIndex)
	return runs.filter(run => run.text.includes(CTC_COPY_STAMP_FRAME.text))
}

function defaultCard() {
	// 'Page N of 3' is narrow enough on A4 that the card keeps its full size.
	const card = referenceDocumentCard(A4[0], A4[1], A4[0] / 2 + 20)
	if (!card) throw new Error("A4 holds the card")
	return card
}

describe("stampNotarialDocumentPages ctcCopyStamp (RON-236)", () => {
	it("stamps CERTIFIED TRUE COPY and the ENP signature on every copied page, beside its seal card", async () => {
		const { bytes, pdf, skips } = await stamped({
			preframedPages: 2,
			ctcCopyStamp: { signature: SIGNATURE },
		})
		expect(skips).toEqual([])
		const card = defaultCard()
		for (const index of [0, 1]) {
			const [text] = await stampText(bytes, index)
			expect(text).toBeDefined()
			expect(text!.bold).toBe(true)
			// The default card sits 6pt off the bottom edge, so the stamp goes directly above it,
			// inside the card's own width.
			expect(text!.y).toBeGreaterThan(card.y + card.height)
			expect(text!.x).toBeGreaterThanOrEqual(card.x)
			expect(text!.x).toBeLessThan(card.x + card.width)
			const images = drawnImages(decodedPageContent(pdf, index))
			expect(images).toHaveLength(1)
			const ink = images[0]!
			expect(ink.y).toBeGreaterThanOrEqual(card.y + card.height)
			expect(ink.y + ink.height).toBeLessThanOrEqual(text!.y)
			expect(ink.x).toBeGreaterThanOrEqual(card.x)
			expect(ink.x + ink.width).toBeLessThanOrEqual(card.x + card.width)
			// No second frame: no page label and no seal card text on the copied page.
			const { runs } = await measurePdfStyle(bytes, index)
			expect(runs.some(run => /Page \d of 3/.test(run.text))).toBe(false)
			expect(runs.some(run => run.text.includes("Roll of Attorneys"))).toBe(false)
		}
	})

	it("puts the stamp below a seal card that was moved up the page", async () => {
		const { bytes, pdf } = await stamped({
			preframedPages: 2,
			sealCards: { 1: { x: 300, y: 500 } },
			ctcCopyStamp: { signature: SIGNATURE },
		})
		const cardBottom = A4[1] - 500 - REFERENCE_FRAME.cardHeight
		const [text] = await stampText(bytes, 0)
		expect(text!.y).toBeLessThan(cardBottom)
		const [ink] = drawnImages(decodedPageContent(pdf, 0))
		expect(ink!.y + ink!.height).toBeLessThanOrEqual(cardBottom)
		expect(ink!.x).toBeGreaterThanOrEqual(300)
		// Page 2 kept its default card, so its stamp is above that one.
		const [second] = await stampText(bytes, 1)
		expect(second!.y).toBeGreaterThan(defaultCard().y + defaultCard().height)
	})

	it("ctcCopyStampBox: below when there is room, else above, else nothing", () => {
		const view = { visualWidth: A4[0], visualHeight: A4[1] }
		const corner = defaultCard()
		expect(ctcCopyStampBox(corner, view)?.placement).toBe("above")
		const raised = { ...corner, y: 300 }
		const below = ctcCopyStampBox(raised, view)
		expect(below?.placement).toBe("below")
		expect(below!.y + below!.height).toBeLessThan(raised.y)
		expect(ctcCopyStampBox({ ...corner, y: 6 }, { visualWidth: A4[0], visualHeight: 80 })).toBe(
			null
		)
	})

	it("prints the stamp with an empty signature line in the preview (no signature yet)", async () => {
		const { bytes, pdf } = await stamped({ preframedPages: 2, ctcCopyStamp: {} })
		expect(await stampText(bytes, 0)).toHaveLength(1)
		expect(drawnImages(decodedPageContent(pdf, 0))).toHaveLength(0)
	})

	it("leaves the certificate page exactly as it is", async () => {
		const plain = await stamped({ preframedPages: 2 })
		const ctc = await stamped({ preframedPages: 2, ctcCopyStamp: { signature: SIGNATURE } })
		// pdf-lib names each embedded resource with a random suffix; the drawing is what matters.
		const drawing = (pdf: PDFDocument) =>
			decodedPageContent(pdf, 2).replace(/\/([A-Za-z]+)-\d+/g, "/$1")
		expect(drawing(ctc.pdf)).toBe(drawing(plain.pdf))
		expect(await stampText(ctc.bytes, 2)).toHaveLength(0)
	})

	it("is inert without preframed pages: a non-CTC package is byte-identical", async () => {
		const plain = await stamped()
		const withOption = await stamped({ ctcCopyStamp: { signature: SIGNATURE } })
		expect(Buffer.from(withOption.bytes).equals(Buffer.from(plain.bytes))).toBe(true)
		const preframed = await stamped({ preframedPages: 2 })
		const preframedAgain = await stamped({ preframedPages: 2, ctcCopyStamp: undefined })
		expect(Buffer.from(preframedAgain.bytes).equals(Buffer.from(preframed.bytes))).toBe(true)
	})

	it("reports a copied page too small to hold the stamp", async () => {
		const { skips } = await stamped(
			{ preframedPages: 2, ctcCopyStamp: { signature: SIGNATURE } },
			[120, 90]
		)
		const ctcSkips = skips.filter(skip => skip.part === "ctcStamp")
		expect(ctcSkips.map(skip => skip.pageNumber)).toEqual([1, 2])
		expect(describeFrameSkips(ctcSkips)[0]?.message).toBe(
			"Page 1: The “CERTIFIED TRUE COPY” stamp was left off because the page is too small to hold it."
		)
	})
})
