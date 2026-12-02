/**
 * QLegal host patch: the Contract Affecting Land certificate (Supreme Court
 * Template 2), black and white.
 *
 *  - the parties sign in a strip down the left margin, one locked slot per
 *    signer, captioned Principal or Witness;
 *  - the v11 body is drawn unchanged, scaled under one `cm`, and every rect
 *    the layout returns is in page space;
 *  - the pages and parcels blanks are two fields each: text, then the number
 *    in parentheses.
 *
 * Fixture people are fake. No secrets, no storage.
 */

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClauseSections,
	clauseHasMarginSignatures,
	COUNT_WORDS_MAX_LENGTH,
	isNotarialInstrument,
	NOTARIAL_INSTRUMENT_INFO,
	NOTARIAL_LAYOUTS,
} from "@repo/qsign-contracts/jurat-layout"
import { NotarialRenderInputSchema } from "@repo/qsign-contracts/notarial-render"

import {
	BODY_LIMIT_T,
	CERTIFICATE_V11,
	CERTIFICATE_V11_MARGIN,
	layoutV11,
	mapRectToPage,
	marginBodyTransform,
	marginSignatureFieldBoxes,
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
import { measurePdfStyleAllPages, type PageStyle } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

const PAGE_H = 842
const M = CERTIFICATE_V11_MARGIN
const LAND = "ACKNOWLEDGMENT_LAND" as const
const PEOPLE = ["Pedro Santos", "Maria dela Cruz", "Juan dela Cruz"]

const inside = (inner: Rect, outer: Rect, slack = 1e-6) =>
	inner.x >= outer.x - slack &&
	inner.y >= outer.y - slack &&
	inner.x + inner.width <= outer.x + outer.width + slack &&
	inner.y + inner.height <= outer.y + outer.height + slack

const overlaps = (a: Rect, b: Rect) =>
	Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.01 &&
	Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.01

/** Extracted text with runs joined: "two ( 2 )" reads "two (2)". */
const flat = (value: string) =>
	value.replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")

function text(segments: Array<{ text: string }>): string {
	return segments.map(segment => segment.text).join("")
}

describe("the instrument registry", () => {
	it("maps Contract Affecting Land to the land acknowledgment and its layout", () => {
		const info = NOTARIAL_INSTRUMENT_INFO.CONTRACT_AFFECTING_LAND
		expect(info).toMatchObject({
			label: "Contract Affecting Land",
			act: "ACKNOWLEDGMENT",
			clause: LAND,
			layout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			marginSignatures: true,
		})
		expect(NOTARIAL_LAYOUTS[info.layout].clause).toBe(info.clause)
		expect(NOTARIAL_LAYOUTS[info.layout].act).toBe(info.act)
		expect(isNotarialInstrument("CONTRACT_AFFECTING_LAND")).toBe(true)
		expect(isNotarialInstrument("contract affecting land")).toBe(false)
		expect(isNotarialInstrument(null)).toBe(false)
	})

	it("only the land clause carries margin signatures", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			expect(clauseHasMarginSignatures(clause), clause).toBe(clause === LAND)
		}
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
})

describe("the land clause's blanks: text, then the number in parentheses", () => {
	const facts = { date: "1st day of May, 2026", totalPages: 3, parcels: 2 }
	const closing = (extra: object = {}) =>
		certificateClauseSections(LAND, { ...facts, ...extra }).closing[0]!

	it("spells the counts out by default, each blank underlined on its own", () => {
		const paragraph = closing()
		expect(text(paragraph)).toContain("consisting of three (3) pages")
		expect(text(paragraph)).toContain("The instrument involves two (2) parcels of land.")
		const blanks = paragraph.filter(segment => segment.underline).map(segment => segment.text)
		expect(blanks).toEqual(["three", "3", "two", "2"])
		// The parentheses are plain text around the number field.
		expect(paragraph.some(segment => segment.text === " (" && !segment.underline)).toBe(true)
		expect(paragraph.some(segment => segment.text === ")" && !segment.underline)).toBe(true)
	})

	it("prints the host's text in the text blank and keeps the number", () => {
		const paragraph = closing({
			pagesInWords: "  Three  ",
			parcelsInWords: "two (2) lots, i.e. two",
		})
		const blanks = paragraph.filter(segment => segment.underline).map(segment => segment.text)
		expect(blanks).toEqual(["Three", "3", "two (2) lots, i.e. two", "2"])
	})

	it("treats a blank host text as absent and cuts an overlong one", () => {
		expect(text(closing({ pagesInWords: "   " }))).toContain("consisting of three (3)")
		const long = "x".repeat(COUNT_WORDS_MAX_LENGTH + 10)
		const blanks = closing({ parcelsInWords: long })
			.filter(segment => segment.underline)
			.map(segment => segment.text)
		expect(blanks[2]).toHaveLength(COUNT_WORDS_MAX_LENGTH)
	})

	it("leaves the plain acknowledgment's wording exactly as it was", () => {
		const plain = certificateClauseSections("ACKNOWLEDGMENT", {
			...facts,
			pagesInWords: "ignored",
		}).closing[0]!
		expect(plain.filter(segment => segment.underline).map(segment => segment.text)).toEqual([
			"three (3)",
		])
		expect(text(plain)).not.toContain("parcel")
	})

	it("the render input accepts the instrument and the two texts, and refuses an unknown instrument", () => {
		const shape = NotarialRenderInputSchema.shape
		expect(shape.instrument.safeParse("CONTRACT_AFFECTING_LAND").success).toBe(true)
		expect(shape.instrument.safeParse("DEED").success).toBe(false)
		expect(shape.pagesInWords.safeParse("three").success).toBe(true)
		expect(shape.parcelsInWords.safeParse("x".repeat(COUNT_WORDS_MAX_LENGTH + 1)).success).toBe(
			false
		)
	})
})

describe("the land layout: a scaled body and the margin strip", () => {
	it("leaves every other act's v11 layout untouched", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS.filter(key => key !== LAND)) {
			for (const count of [1, 6]) {
				const layout = certificateLayout(11, count, clause)
				expect(layout.body, clause).toBeUndefined()
				expect(layout.rects.marginSignatures, clause).toBeUndefined()
				expect(layout).toEqual(layoutV11(count, 6, clause))
			}
		}
	})

	it("maps every base rect onto the page with the body's cm", () => {
		for (const count of [1, 3, 6]) {
			const layout = certificateLayout(11, count, LAND)
			const base = layoutV11(count, 6, LAND)
			const transform = marginBodyTransform()
			expect(layout.body).toEqual({ ...transform, base })
			const mapped = certificateRects(base).map(rect => mapRectToPage(rect, transform))
			expect(certificateRects(layout)).toEqual(mapped)
			// Anchored at box A's top-right corner.
			const [a] = layout.bounds.containers!
			const [baseA] = base.bounds.containers!
			expect(a!.x + a!.width).toBeCloseTo(baseA!.x + baseA!.width, 6)
			expect(a!.y + a!.height).toBeCloseTo(baseA!.y + baseA!.height, 6)
			// The notary's locked ink slot is a mapped slot, not the base's.
			expect(layout.rects.signature).toEqual(mapRectToPage(base.rects.signature, transform))
		}
	})

	it("one margin slot per signer row, top to bottom, inside the strip and clear of the body", () => {
		for (const count of [1, 2, 3, 4, 5, 6]) {
			const layout = certificateLayout(11, count, LAND)
			const slots = layout.rects.marginSignatures!
			expect(slots).toHaveLength(count)
			const strip: Rect = {
				x: M.stripX0,
				y: layout.bounds.bottom,
				width: M.stripX1 - M.stripX0,
				height: PAGE_H - CERTIFICATE_V11.a.t0 - layout.bounds.bottom,
			}
			slots.forEach((slot, index) => {
				expect(inside(slot, strip), `${count}: slot ${index} in the strip`).toBe(true)
				expect(slot.height).toBeLessThanOrEqual(M.slotMaxHeight)
				expect(slot.x + slot.width).toBeLessThan(layout.bounds.left)
				const next = slots[index + 1]
				if (next) expect(next.y + next.height).toBeLessThan(slot.y)
				for (const rect of certificateRects(layout)) {
					expect(overlaps(slot, rect), `${count}: slot ${index} vs a body rect`).toBe(false)
				}
			})
			expect(PAGE_H - layout.bounds.bottom).toBeLessThanOrEqual(BODY_LIMIT_T)
		}
	})

	it("hands the host the slots as rotated signing-field boxes (top-left origin)", () => {
		const layout = certificateLayout(11, 3, LAND)
		const boxes = marginSignatureFieldBoxes(layout)
		expect(boxes).toHaveLength(3)
		boxes.forEach((box, index) => {
			const slot = layout.rects.marginSignatures![index]!
			expect(box).toEqual({
				x: slot.x,
				y: PAGE_H - slot.y - slot.height,
				width: slot.width,
				height: slot.height,
				rotation: 270,
			})
		})
		expect(marginSignatureFieldBoxes(certificateLayout(11, 3, "ACKNOWLEDGMENT"))).toEqual([])
	})
})

async function composeLand(labels?: Array<"Principal" | "Witness">) {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	pdf.addPage([595, 842]).drawText("Deed", { x: 72, y: 700, size: 12, font, color: rgb(0, 0, 0) })
	const layout = certificateLayout(11, PEOPLE.length, LAND)
	const certificatePages = await composeCertificateTemplate(pdf, layout, {
		...prefill(PEOPLE),
		clauseFacts: { totalPages: 2, parcels: 1, signerCount: PEOPLE.length },
		...(labels ? { marginSignatureLabels: labels } : {}),
	})
	return { bytes: await pdf.save({ useObjectStreams: false }), layout, certificatePages }
}

const strokedBoxes = (page: PageStyle) => page.rects.filter(rect => rect.stroked && !rect.filled)

describe("the composed and sealed land certificate", () => {
	it("draws the strip, one outlined cell per slot, and the captions, in black", async () => {
		const { bytes, layout } = await composeLand(["Principal", "Principal", "Witness"])
		const page = (await measurePdfStyleAllPages(bytes))[1]!
		const boxes = strokedBoxes(page)
		for (const slot of layout.rects.marginSignatures!) {
			const cell = boxes.find(
				box =>
					Math.abs(box.x - (slot.x - 0.375)) < 0.05 &&
					Math.abs(box.x + box.width - (slot.x + slot.width + 0.375)) < 0.05
			)
			expect(cell, "an outlined ink cell").toBeDefined()
		}
		const captions = page.runs.filter(run => run.x < M.stripX1).map(run => run.text)
		expect(captions).toEqual(["Principal", "Principal", "Witness"])
		for (const rect of page.rects.filter(rect => rect.x < M.stripX1)) {
			expect(rect.grey).toBeLessThanOrEqual(0.01)
		}
	})

	it('captions every slot "Principal" when the host names no roles', async () => {
		const { bytes } = await composeLand()
		const page = (await measurePdfStyleAllPages(bytes))[1]!
		expect(page.runs.filter(run => run.x < M.stripX1).map(run => run.text)).toEqual([
			"Principal",
			"Principal",
			"Principal",
		])
	})

	it("keeps the parties' margin ink through the act and prints the host's blank texts", async () => {
		const { bytes, layout, certificatePages } = await composeLand()
		const merged = await mergeSignatures(
			bytes,
			marginSignatureFieldBoxes(layout).map((box, index) => ({
				id: `margin-${index}`,
				signatureValue: PEOPLE[index]!,
				signatureType: "typed",
				...box,
				pageNumber: 2,
				fitToBox: true,
			}))
		)
		expect(merged.skipped).toEqual([])
		const resolved = await composeResolvedNotarizedPdf({
			merged: merged.bytes,
			snapshot: SNAPSHOT,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages,
			layoutVersion: 11,
			signerCount: PEOPLE.length,
			notarialLayout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			pageFrame: "qsign-reference",
			parcelCount: 4,
			pagesInWords: "TWO",
			parcelsInWords: "four lots",
		})
		const words = flat(extractPdfText(resolved.bytes))
		expect(words).toContain("consisting of TWO (2) pages")
		expect(words).toContain("involves four lots (4) parcels of land")
		// The act never erases a margin slot: the merged signatures are still there.
		const page = (await measurePdfStyleAllPages(resolved.bytes))[1]!
		for (const [index, name] of PEOPLE.entries()) {
			const slot = layout.rects.marginSignatures![index]!
			const run = page.runs.find(item => item.text === name)
			expect(run, name).toBeDefined()
			expect(run!.x).toBeGreaterThanOrEqual(slot.x - 0.01)
			expect(run!.x).toBeLessThanOrEqual(slot.x + slot.width + 0.01)
			expect(run!.y).toBeGreaterThanOrEqual(slot.y - 0.01)
			expect(run!.y).toBeLessThanOrEqual(slot.y + slot.height + 0.01)
		}
	})

	it("a host render with the instrument composes the land certificate", async () => {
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
				docType: "Deed of Absolute Sale",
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
			parcelsInWords: "two",
			verifyUrl: "https://verify.notario.example/act",
			qrPayload: "https://verify.notario.example/act/ENB-11",
			sealImage: SNAPSHOT.sealImage,
			notarizedAt: new Date("2026-08-10T01:05:00Z"),
			ipLocation: "Mandaue City, Cebu",
			mode: "REN",
		})
		const words = flat(extractPdfText(Buffer.from(bytes)))
		expect(words).toContain("involves two (2) parcels of land")
		const page = (await measurePdfStyleAllPages(bytes))[0]!
		expect(page.runs.filter(run => run.x < M.stripX1).map(run => run.text)).toEqual([
			"Principal",
			"Principal",
			"Principal",
		])
	})
})
