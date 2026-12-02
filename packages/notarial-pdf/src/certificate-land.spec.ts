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

import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClauseSections,
	certificateTextFieldsRequired,
	clauseAcceptsCertificateFields,
	isNotarialInstrument,
	LAND_COUNT_BLANK,
	NOTARIAL_INSTRUMENT_INFO,
	NOTARIAL_LAYOUTS,
} from "@repo/qsign-contracts/jurat-layout"
import { NotarialRenderInputSchema } from "@repo/qsign-contracts/notarial-render"

import { layoutV11 } from "./certificate-layout-v11.js"
import { certificateLayout } from "./certificate-layout.js"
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
	it("maps Contract Affecting Land to the land acknowledgment, ENP-plotted, two text fields", () => {
		const info = NOTARIAL_INSTRUMENT_INFO.CONTRACT_AFFECTING_LAND
		expect(info).toMatchObject({
			label: "Contract Affecting Land",
			act: "ACKNOWLEDGMENT",
			clause: LAND,
			layout: "LAND_CONTRACT_ACKNOWLEDGMENT",
			certificateFields: true,
			certificateTextFields: 2,
		})
		expect(NOTARIAL_LAYOUTS[info.layout].clause).toBe(LAND)
		expect(isNotarialInstrument("CONTRACT_AFFECTING_LAND")).toBe(true)
		expect(isNotarialInstrument("contract affecting land")).toBe(false)
		expect(isNotarialInstrument(null)).toBe(false)
	})

	it("only the land clause takes ENP fields on its certificate page", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			expect(clauseAcceptsCertificateFields(clause), clause).toBe(clause === LAND)
			expect(certificateTextFieldsRequired(clause), clause).toBe(clause === LAND ? 2 : 0)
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
			expect(sentence).toContain(EMPTY_PAGES)
			expect(sentence).toContain(EMPTY_PARCELS)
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

describe("the land layout is the v11 layout, at full size, with nothing pre-placed", () => {
	it("matches layoutV11 for the land clause, with no extra rects", () => {
		for (const count of [1, 3, 6]) {
			const layout = certificateLayout(11, count, LAND)
			expect(layout).toEqual(layoutV11(count, 6, LAND))
			expect(Object.keys(layout.rects)).toEqual(
				Object.keys(certificateLayout(11, count, "ACKNOWLEDGMENT").rects)
			)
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
	it("composes no margin strip or captions, and prints the blanks empty", async () => {
		const { bytes } = await composeLand()
		const page = (await measurePdfStyleAllPages(bytes))[1]!
		const runs = page.runs.map(run => run.text)
		expect(runs).not.toContain("Principal")
		expect(runs).not.toContain("Witness")
		const words = flat(extractPdfText(Buffer.from(bytes)))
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
