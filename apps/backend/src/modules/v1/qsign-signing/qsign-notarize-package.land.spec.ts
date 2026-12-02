import { PDFDocument, StandardFonts } from "pdf-lib"

import { extractPdfText } from "@repo/notarial-pdf/testing"
import type { NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import {
	certificateTextFieldsMessage,
	composeQsignUnsignedPackage,
	splitCertificatePageInk,
	withoutCountParentheses,
} from "./qsign-notarize-package"
import { offPageMessage } from "./qsign-signing.placement"

/**
 * Contract Affecting Land: the ENP plots fields on the certificate page itself. Their ink goes
 * on after the certificate is resolved, and the act is not sealed until the ENP's text fields
 * on the empty pages and parcels blanks are plotted and filled. Fixture people are fake.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

jest.setTimeout(120_000)

const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

function renderInput(instrument?: "CONTRACT_AFFECTING_LAND"): NotarialRenderInput {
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
			signatureImage: TINY_PNG,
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
		affiants: ["Pedro Santos", "Maria dela Cruz"].map(fullName => ({
			fullName,
			competentEvidence: {
				idType: "Driver License",
				idNumber: "DL-100",
				issuedOn: "2019-03-01",
				issuedPlace: "Cebu",
			},
		})),
		actType: "ACKNOWLEDGMENT",
		...(instrument ? { instrument } : {}),
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-11",
		sealImage: Buffer.from(TINY_PNG.split(",")[1]!, "base64"),
		notarizedAt: new Date("2026-08-10T01:05:00Z"),
		ipLocation: "Mandaue City, Cebu",
		mode: "REN",
	}
}

async function twoPagePdf(): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.TimesRoman)
	for (const label of ["Deed page one", "Deed page two"]) {
		pdf.addPage([595, 842]).drawText(label, { x: 72, y: 760, size: 12, font })
	}
	return pdf.save()
}

const typed = (id: string, value: string, pageNumber: number) => ({
	id,
	signatureValue: value,
	signatureType: "typed" as const,
	x: 200,
	y: 420,
	width: 120,
	height: 16,
	pageNumber,
	rotation: 0 as const,
	fitToBox: true,
})

describe("Contract Affecting Land certificate fields", () => {
	it("splits ink on the uploaded pages from ink on the certificate page", () => {
		const ink = [typed("a", "x", 1), typed("b", "y", 2), typed("c", "z", 3)]
		const { content, certificate } = splitCertificatePageInk(ink, 2)
		expect(content.map(item => item.id)).toEqual(["a", "b"])
		expect(certificate.map(item => item.id)).toEqual(["c"])
	})

	it("prints the ENP's certificate-page text over the empty blanks, after the resolve", async () => {
		const original = await twoPagePdf()
		const land = await composeQsignUnsignedPackage({
			originalPdf: original,
			signatures: [typed("pages", "THREE (3)", 3), typed("deed", "Initialled", 1)],
			renderInput: renderInput("CONTRACT_AFFECTING_LAND"),
			verificationCode: "7F3KM9D2BX",
		})
		const text = extractPdfText(Buffer.from(land.bytes)).replace(/\s+/g, " ")
		expect(text).toContain("THREE (3)")
		expect(text).toContain("Initialled")
		expect(text).toContain("parcel(s) of land")
		expect(text).not.toMatch(/consisting of (one|two|three) \(/)
	})

	it("every other act merges as before: nothing goes on its certificate page", async () => {
		const original = await twoPagePdf()
		const plain = await composeQsignUnsignedPackage({
			originalPdf: original,
			signatures: [typed("stray", "STRAY TEXT", 3)],
			renderInput: renderInput(),
			verificationCode: "7F3KM9D2BX",
		})
		const text = extractPdfText(Buffer.from(plain.bytes)).replace(/\s+/g, " ")
		expect(text).not.toContain("STRAY TEXT")
		expect(text).toContain("consisting of three (3) pages")
	})

	it("refuses the seal until the ENP's four certificate text fields are plotted and filled", () => {
		const content = 2
		const filled = ["three", "3", "two", "2"].map(signatureValue => ({ page: 3, signatureValue }))
		expect(certificateTextFieldsMessage([], content, 4)).toMatch(/Plot a text field/)
		// The pages text alone, or one pair, is not enough: each blank takes a text and a number.
		expect(certificateTextFieldsMessage(filled.slice(0, 2), content, 4)).toMatch(
			/Plot a text field/
		)
		expect(
			certificateTextFieldsMessage(
				[...filled.slice(0, 3), { page: 1, signatureValue: "on the deed, not the certificate" }],
				content,
				4
			)
		).toMatch(/Plot a text field/)
		expect(
			certificateTextFieldsMessage(
				[...filled.slice(0, 3), { page: 3, signatureValue: "  " }],
				content,
				4
			)
		).toMatch(/Fill every text field/)
		expect(certificateTextFieldsMessage(filled, content, 4)).toBeNull()
		// Other acts require none.
		expect(certificateTextFieldsMessage([], content, 0)).toBeNull()
	})

	it("prints the count once: a typed '(3)' loses its wrapping pair, other text is untouched", () => {
		const ink = [
			typed("a", "(3)", 3),
			typed("b", "( 2 )", 3),
			typed("c", "three", 3),
			typed("d", "THREE (3)", 3),
			{ ...typed("e", TINY_PNG, 3), signatureType: "drawn" as const },
		]
		expect(withoutCountParentheses(ink).map(item => item.signatureValue)).toEqual([
			"3",
			"2",
			"three",
			"THREE (3)",
			TINY_PNG,
		])
	})

	it("seals 'three (3)' once: text and number plotted apart, no doubled parentheses", async () => {
		const land = await composeQsignUnsignedPackage({
			originalPdf: await twoPagePdf(),
			signatures: [
				{ ...typed("t1", "three", 3), x: 160 },
				{ ...typed("n1", "(3)", 3), x: 240 },
			],
			renderInput: renderInput("CONTRACT_AFFECTING_LAND"),
			verificationCode: "7F3KM9D2BX",
		})
		const text = extractPdfText(Buffer.from(land.bytes)).replace(/\s+/g, " ")
		expect(text).toContain("three")
		expect(text).not.toContain("((")
		expect(text).not.toContain("(3)")
	})

	it("accepts a rotated signature plotted flush with the certificate page's left edge", () => {
		const A4 = { width: 595, height: 842 }
		const margin = {
			role: "notary" as const,
			type: "signature" as const,
			quicksignSignerId: "notary-1",
			signerUserId: null,
			label: "Margin signature",
			page: 3,
			x: 0,
			y: 140,
			width: 60,
			height: 150,
			rotation: 270 as const,
		}
		expect(offPageMessage([margin], [A4, A4, A4])).toBeNull()
		// Past the page edge is still refused.
		expect(offPageMessage([{ ...margin, x: -5 }], [A4, A4, A4])).not.toBeNull()
	})
})
