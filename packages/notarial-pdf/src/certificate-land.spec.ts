/**
 * QLegal host patch: the Contract Affecting Land certificate (Supreme Court
 * Template 2), black and white.
 *
 *  - nothing is pre-placed for the parties: no margin slots, no captions, and
 *    the v11 body at full size. The ENP plots every field on the certificate
 *    page, as on any page;
 *  - the pages and parcels blanks print empty, "______ (__)". The ENP plots a
 *    required text field over each; nothing is auto-filled.
 *
 * Fixture people are fake. No secrets, no storage.
 */

import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	rgb,
	StandardFonts,
	type PDFRawStream,
} from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClauseSections,
	certificateTextFieldsRequired,
	clauseAcceptsCertificateFields,
	clauseHasWideLeftMargin,
	isNotarialInstrument,
	LAND_COUNT_BLANK,
	NOTARIAL_INSTRUMENT_INFO,
	NOTARIAL_LAYOUTS,
} from "@repo/qsign-contracts/jurat-layout"
import { NotarialRenderInputSchema } from "@repo/qsign-contracts/notarial-render"

import {
	CERTIFICATE_V11,
	CERTIFICATE_V11_MARGIN,
	layoutV11,
	mapRectToPage,
	marginBodyTransform,
	wideLeftMarginWidth,
} from "./certificate-layout-v11.js"
import { certificateLayout, certificateRects, type Rect } from "./certificate-layout.js"
import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import { mergeSignatures } from "./merge-signatures.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import {
	clauseKeyForRenderInput,
	notarialLayoutForRenderInput,
	renderNotarialCertificate,
} from "./render-notarial-certificate.js"
import { prefill, SNAPSHOT, VERIFY } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"
import { solidPngDataUrl } from "./testing/solid-png.js"

const LAND = "ACKNOWLEDGMENT_LAND" as const
const PEOPLE = ["Pedro Santos", "Maria dela Cruz", "Juan dela Cruz"]
const EMPTY_PAGES = `consisting of ${LAND_COUNT_BLANK} pages`
const EMPTY_PARCELS = `The instrument involves ${LAND_COUNT_BLANK} parcel(s) of land.`

/** Extracted text with runs joined. */
const flat = (value: string) => value.replace(/\s+/g, " ")

function text(segments: Array<{ text: string }>): string {
	return segments.map(segment => segment.text).join("")
}

describe("the instrument registry", () => {
	it("maps Contract Affecting Land to the land acknowledgment, ENP-plotted, four text fields", () => {
		const info = NOTARIAL_INSTRUMENT_INFO.CONTRACT_AFFECTING_LAND
		expect(info).toMatchObject({
			label: "Contract Affecting Land",
			act: "ACKNOWLEDGMENT",
			clause: LAND,
			layout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			certificateFields: true,
			wideLeftMargin: true,
			certificateTextFields: 4,
		})
		expect(NOTARIAL_LAYOUTS[info.layout].clause).toBe(LAND)
		expect(isNotarialInstrument("CONTRACT_AFFECTING_LAND")).toBe(true)
		expect(isNotarialInstrument("contract affecting land")).toBe(false)
		expect(isNotarialInstrument(null)).toBe(false)
	})

	it("only the land clause takes ENP fields on its certificate page", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			expect(clauseAcceptsCertificateFields(clause), clause).toBe(clause === LAND)
			expect(clauseHasWideLeftMargin(clause), clause).toBe(clause === LAND)
			expect(certificateTextFieldsRequired(clause), clause).toBe(clause === LAND ? 4 : 0)
		}
		expect(clauseAcceptsCertificateFields(null)).toBe(false)
	})

	it("an instrument picks its clause only for its own act", () => {
		const instrument = "CONTRACT_AFFECTING_LAND" as const
		expect(clauseKeyForRenderInput({ actType: "ACKNOWLEDGMENT", instrument })).toBe(LAND)
		expect(notarialLayoutForRenderInput({ actType: "ACKNOWLEDGMENT", instrument })).toBe(
			"LAND_CONTRACT_ACKNOWLEDGMENT"
		)
		expect(clauseKeyForRenderInput({ actType: "JURAT", instrument })).toBe("JURAT")
		expect(notarialLayoutForRenderInput({ actType: "JURAT", instrument })).toBeNull()
		expect(clauseKeyForRenderInput({ actType: "ACKNOWLEDGMENT" })).toBe("ACKNOWLEDGMENT")
		expect(notarialLayoutForRenderInput({ actType: "ACKNOWLEDGMENT" })).toBeNull()
	})

	it("the render input accepts the instrument and refuses an unknown one; no blank texts", () => {
		const shape = NotarialRenderInputSchema.shape
		expect(shape.instrument.safeParse("CONTRACT_AFFECTING_LAND").success).toBe(true)
		expect(shape.instrument.safeParse("DEED").success).toBe(false)
		expect("pagesInWords" in shape).toBe(false)
		expect("parcelsInWords" in shape).toBe(false)
	})
})

describe("the land clause leaves its blanks empty", () => {
	it("prints '______ (__)' for pages and parcels, whatever the counts", () => {
		for (const [totalPages, parcels] of [
			[1, 1],
			[3, 2],
			[12, 7],
		] as const) {
			const paragraph = certificateClauseSections(LAND, {
				date: "1st day of May, 2026",
				totalPages,
				parcels,
			}).closing[0]!
			const sentence = text(paragraph)
			expect(LAND_COUNT_BLANK).toBe("______________ (__)")
			expect(sentence).toContain(EMPTY_PAGES)
			expect(sentence).toContain(EMPTY_PARCELS)
			expect(sentence).toContain("______________ (__)")
			expect(sentence).not.toContain("(____)")
			// No count in words or digits, no "one (1)" default.
			expect(sentence).not.toMatch(/\(\d+\)/)
			expect(sentence).not.toMatch(/\b(one|two|three|seven|twelve)\b/)
			expect(paragraph.filter(segment => segment.underline)).toEqual([])
		}
	})

	it("leaves the plain acknowledgment's wording exactly as it was", () => {
		const plain = certificateClauseSections("ACKNOWLEDGMENT", {
			date: "1st day of May, 2026",
			totalPages: 3,
			parcels: 2,
		}).closing[0]!
		expect(plain.filter(segment => segment.underline).map(segment => segment.text)).toEqual([
			"three (3)",
		])
		expect(text(plain)).toContain("consisting of three (3) pages")
		expect(text(plain)).not.toContain("parcel")
	})
})

const PAGE_W = 595
const PAGE_H = 842

const overlaps = (a: Rect, b: Rect) =>
	Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.01 &&
	Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.01

describe("the land layout keeps a wide, empty left margin", () => {
	const M = CERTIFICATE_V11_MARGIN

	it("scales the body to 0.9 and leaves the margin ~80 pt wide (v11 had 25.5, v1 80)", () => {
		expect(M.scale).toBe(0.9)
		expect(wideLeftMarginWidth()).toBeCloseTo(79.94, 1)
		const land = certificateLayout(11, 3, LAND)
		const plain = certificateLayout(11, 3, "ACKNOWLEDGMENT")
		expect(land.bounds.left).toBeCloseTo(wideLeftMarginWidth(), 6)
		expect(plain.bounds.left).toBeCloseTo(CERTIFICATE_V11.boxLeft, 6)
		// Same right edge: the page's right margin and the header stay.
		expect(land.bounds.right).toBeCloseTo(plain.bounds.right, 6)
	})

	it("adds no rects: nothing is pre-placed in the margin", () => {
		for (const count of [1, 3, 6]) {
			const land = certificateLayout(11, count, LAND)
			expect(Object.keys(land.rects)).toEqual(
				Object.keys(certificateLayout(11, count, "ACKNOWLEDGMENT").rects)
			)
			// Every rect, locked notary slot included, is right of the margin.
			for (const rect of certificateRects(land)) {
				expect(rect.x).toBeGreaterThanOrEqual(wideLeftMarginWidth() - 1e-6)
			}
		}
	})

	it("maps every base rect onto the page with the body's cm", () => {
		for (const count of [1, 3, 6]) {
			const layout = certificateLayout(11, count, LAND)
			const base = layoutV11(count, 6, LAND)
			const transform = marginBodyTransform()
			expect(layout.body).toEqual({ ...transform, base })
			expect(certificateRects(layout)).toEqual(
				certificateRects(base).map(rect => mapRectToPage(rect, transform))
			)
			expect(layout.rects.signature).toEqual(mapRectToPage(base.rects.signature, transform))
		}
	})

	it("leaves every other act's v11 layout exactly as it was", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS.filter(key => key !== LAND)) {
			for (const count of [1, 6]) {
				const layout = certificateLayout(11, count, clause)
				expect(layout.body, clause).toBeUndefined()
				expect(layout).toEqual(layoutV11(count, 6, clause))
			}
		}
	})
})

async function composeLand() {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	pdf.addPage([595, 842]).drawText("Deed", { x: 72, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	const layout = certificateLayout(11, PEOPLE.length, LAND)
	const certificatePages = await composeCertificateTemplate(pdf, layout, {
		...prefill(PEOPLE),
		clauseFacts: { totalPages: 2, parcels: 1, signerCount: PEOPLE.length },
	})
	return { bytes: await pdf.save({ useObjectStreams: false }), layout, certificatePages }
}

describe("the composed and sealed land certificate", () => {
	it("prints nothing in the margin: no slots, boxes or captions, blanks empty", async () => {
		const { bytes } = await composeLand()
		const page = (await measurePdfStyleAllPages(bytes))[1]!
		const runs = page.runs.map(run => run.text)
		expect(runs).not.toContain("Principal")
		expect(runs).not.toContain("Witness")
		const margin = wideLeftMarginWidth()
		expect(page.runs.filter(run => run.x < margin - 1)).toEqual([])
		expect(page.rects.filter(rect => rect.x + rect.width < margin - 1)).toEqual([])
		// The page chrome (header, frame) is the body's, never the margin's.
		expect(page.rects.filter(rect => rect.x < margin - 1).length).toBe(0)
		const words = flat(extractPdfText(Buffer.from(bytes)))
		expect(words).toContain("______________ (__) pages")
		expect(words).toContain("______________ (__) parcel(s)")
		expect(words).not.toContain("(____)")
		expect(words).not.toMatch(/consisting of (one|two) \(/)
	})

	it("keeps the ENP's plotted fields on the certificate page and auto-fills nothing", async () => {
		const { bytes, certificatePages } = await composeLand()
		const resolved = await composeResolvedNotarizedPdf({
			merged: bytes,
			snapshot: SNAPSHOT,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages,
			layoutVersion: 11,
			signerCount: PEOPLE.length,
			notarialLayout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			pageFrame: "qsign-reference",
			parcelCount: 4,
		})
		const sealed = flat(extractPdfText(resolved.bytes))
		expect(sealed).toContain(EMPTY_PAGES)
		expect(sealed).toContain(EMPTY_PARCELS)
		expect(sealed).not.toMatch(/\((2|4)\) (pages|parcel)/)
		// The host merges the ENP's certificate-page fields after the resolve.
		const filled = await mergeSignatures(resolved.bytes, [
			{
				id: "pages",
				signatureValue: "TWO (2)",
				signatureType: "typed",
				x: 200,
				y: 400,
				width: 90,
				height: 14,
				pageNumber: 2,
				fitToBox: true,
			},
		])
		expect(filled.skipped).toEqual([])
		expect(flat(extractPdfText(filled.bytes))).toContain("TWO (2)")
	})

	it("a host render with the instrument composes the land certificate, blanks empty", async () => {
		const bytes = await renderNotarialCertificate({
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
			enb: { docNo: 11, pageNo: 3, book: "7", series: "2026" },
			edst: {
				status: "PAID",
				reference: "25-0000067-0000032",
				amount: "PHP 30.00",
				paidAt: new Date("2026-10-08T07:25:00Z"),
				dsCode: "DS114",
				docType: "Contract Affecting Land",
			},
			affiants: PEOPLE.map(fullName => ({
				fullName,
				competentEvidence: {
					idType: "Driver License",
					idNumber: "DL-100",
					issuedOn: "2019-03-01",
					issuedPlace: "Cebu",
				},
			})),
			actType: "ACKNOWLEDGMENT",
			instrument: "CONTRACT_AFFECTING_LAND",
			parcelCount: 2,
			verifyUrl: "https://verify.notario.example/act",
			qrPayload: "https://verify.notario.example/act/ENB-11",
			sealImage: SNAPSHOT.sealImage,
			notarizedAt: new Date("2026-08-10T01:05:00Z"),
			ipLocation: "Mandaue City, Cebu",
			mode: "REN",
		})
		const words = flat(extractPdfText(Buffer.from(bytes)))
		expect(words).toContain(EMPTY_PARCELS)
		expect(words).not.toContain("two (2) parcels")
	})
})

type Matrix = [number, number, number, number, number, number]
const multiply = (m: Matrix, n: Matrix): Matrix => [
	m[0] * n[0] + m[1] * n[2],
	m[0] * n[1] + m[1] * n[3],
	m[2] * n[0] + m[3] * n[2],
	m[2] * n[1] + m[3] * n[3],
	m[4] * n[0] + m[5] * n[2] + n[4],
	m[4] * n[1] + m[5] * n[3] + n[5],
]
const apply = (m: Matrix, x: number, y: number) => ({
	x: m[0] * x + m[2] * y + m[4],
	y: m[1] * x + m[3] * y + m[5],
})

/** Where each image on a page is painted: its unit square under the CTM at `Do`, read from the PDF. */
async function paintedImages(bytes: Uint8Array, pageIndex: number) {
	const pdf = await PDFDocument.load(bytes)
	const contents = pdf.getPage(pageIndex).node.Contents()
	const streams =
		contents instanceof PDFArray
			? contents.asArray().map(ref => pdf.context.lookup(ref))
			: [contents]
	const content = streams
		.map(stream =>
			Buffer.from(decodePDFRawStream(stream as PDFRawStream).decode()).toString("latin1")
		)
		.join("\n")
	const stack: Matrix[] = []
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const operands: string[] = []
	const found: Array<{ left: number; right: number; bottom: number; top: number }> = []
	for (const token of content.split(/\s+/).filter(Boolean)) {
		if (token === "q") stack.push(ctm)
		else if (token === "Q") ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
		else if (token === "cm") ctm = multiply(operands.slice(-6).map(Number) as Matrix, ctm)
		else if (token === "Do") {
			const corners = [apply(ctm, 0, 0), apply(ctm, 1, 0), apply(ctm, 0, 1), apply(ctm, 1, 1)]
			const xs = corners.map(c => c.x)
			const ys = corners.map(c => c.y)
			found.push({
				left: Math.min(...xs),
				right: Math.max(...xs),
				bottom: Math.min(...ys),
				top: Math.max(...ys),
			})
		}
		if (/^-?[\d.]+(e-?\d+)?$/i.test(token)) operands.push(token)
		else if (!token.startsWith("/")) operands.length = 0
	}
	return found
}

describe("ENP-plotted rotated signatures in the left margin", () => {
	it("print at the seal, after the redraw, inside the margin and the page edge", async () => {
		const { bytes, certificatePages } = await composeLand()
		const resolved = await composeResolvedNotarizedPdf({
			merged: bytes,
			snapshot: SNAPSHOT,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages,
			layoutVersion: 11,
			signerCount: PEOPLE.length,
			notarialLayout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			pageFrame: "qsign-reference",
		})
		const before = (await paintedImages(resolved.bytes, 1)).length
		const margin = wideLeftMarginWidth()
		// Top-left boxes as the editor stores them, rotation 270 (bottom-to-top), flush with
		// the page edge and spanning most of the margin's height. The aspect matches the box.
		const boxes = [
			{ x: 0, y: 140, width: 60, height: 150 },
			{ x: 0, y: 330, width: margin - 2, height: 150 },
			{ x: 10, y: 520, width: 55, height: 140 },
		]
		const merged = await mergeSignatures(
			resolved.bytes,
			boxes.map((box, index) => ({
				id: `margin-${index}`,
				signatureValue: solidPngDataUrl(box.height, box.width),
				signatureType: "drawn",
				...box,
				pageNumber: 2,
				rotation: 270,
			}))
		)
		expect(merged.skipped).toEqual([])
		expect(merged.merged).toBe(3)
		const painted = (await paintedImages(merged.bytes, 1)).slice(before)
		expect(painted).toHaveLength(3)
		painted.forEach((image, index) => {
			const box = boxes[index]!
			// Inside the page: not clipped at the edge.
			expect(image.left, `${index} left`).toBeGreaterThanOrEqual(-1e-6)
			expect(image.bottom, `${index} bottom`).toBeGreaterThanOrEqual(0)
			expect(image.top, `${index} top`).toBeLessThanOrEqual(PAGE_H)
			// Inside its plotted box, and inside the empty margin.
			expect(image.left).toBeGreaterThanOrEqual(box.x - 1e-6)
			expect(image.right).toBeLessThanOrEqual(box.x + box.width + 1e-6)
			expect(image.right).toBeLessThanOrEqual(margin + 1e-6)
			expect(image.right).toBeLessThanOrEqual(PAGE_W)
			// Sideways: taller than wide.
			expect(image.top - image.bottom).toBeGreaterThan(image.right - image.left)
		})
		// None of it lands on the certificate body.
		const land = certificateLayout(11, PEOPLE.length, LAND)
		for (const image of painted) {
			const rect = {
				x: image.left,
				y: image.bottom,
				width: image.right - image.left,
				height: image.top - image.bottom,
			}
			for (const body of certificateRects(land)) expect(overlaps(rect, body)).toBe(false)
		}
	})
})
