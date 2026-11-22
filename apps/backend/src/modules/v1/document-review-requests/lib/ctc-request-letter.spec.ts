import { PDFDocument } from "pdf-lib"

import {
	CTC_LETTER_REQUIRED_MESSAGE,
	CTC_LETTER_UNEXPECTED_MESSAGE,
	ctcRequestLetterError,
	renderCtcRequestLetterPdf,
	shapeCtcRequestLetterSummary,
	toStoredCtcRequestLetter,
} from "./ctc-request-letter"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

/** 1×1 transparent PNG. */
const PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

const letterInput = {
	dateOfRequest: "November 22, 2026",
	requestingPartyName: "Juan Dela Cruz",
	enpName: "Atty. Maria Santos",
	dateOfNotarization: "October 1, 2026",
	commissionNo: "NPN-2026-00013",
	documentType: "Memorandum of Agreement",
	principals: "Juan Dela Cruz",
	enfName: "NotarioPH",
	enbDocEntryNo: "62 - 23 - 11 - 2026",
	purpose: "Bank requirement — ₱ loan “verification”",
	attachments: "",
	address: "Makati City",
	email: "juan@example.com",
	contactNumber: "+63 917 000 0000",
	signature: { imageDataUrl: PNG, signatureType: "drawn" as const },
}

describe("ctc-request-letter (RON-127)", () => {
	describe("ctcRequestLetterError", () => {
		it("requires a letter on every Certified True Copy document", () => {
			expect(ctcRequestLetterError([{ notarizationType: "copy_certification" }])).toBe(
				CTC_LETTER_REQUIRED_MESSAGE
			)
		})

		it("uses the request-level act when the document has none", () => {
			expect(ctcRequestLetterError([{}], "copy_certification")).toBe(CTC_LETTER_REQUIRED_MESSAGE)
		})

		it("rejects a letter on any other act", () => {
			expect(
				ctcRequestLetterError([{ notarizationType: "jurat", ctcRequestLetter: letterInput }])
			).toBe(CTC_LETTER_UNEXPECTED_MESSAGE)
		})

		it("accepts a CTC with its letter next to an ordinary act", () => {
			expect(
				ctcRequestLetterError([
					{ notarizationType: "copy_certification", ctcRequestLetter: letterInput },
					{ notarizationType: "acknowledgment" },
				])
			).toBeNull()
		})
	})

	it("stores the signing time and leaves the image out of the API summary", () => {
		const stored = toStoredCtcRequestLetter(letterInput, new Date("2026-11-22T06:00:00.000Z"))
		expect(stored.signedAt).toBe("2026-11-22T06:00:00.000Z")
		expect(stored.signature.imageDataUrl).toBe(PNG)

		const summary = shapeCtcRequestLetterSummary(stored)
		expect(summary).not.toHaveProperty("signature")
		expect(summary).toMatchObject({ signatureType: "drawn", enbDocEntryNo: "62 - 23 - 11 - 2026" })
		expect(shapeCtcRequestLetterSummary(null)).toBeNull()
	})

	it("renders a one-page PDF with the signature, even with non-WinAnsi characters", async () => {
		const stored = toStoredCtcRequestLetter(letterInput, new Date("2026-11-22T06:00:00.000Z"))
		const bytes = await renderCtcRequestLetterPdf(stored)
		expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
		const pdf = await PDFDocument.load(bytes)
		expect(pdf.getPageCount()).toBe(1)
		expect(pdf.getTitle()).toBe("Copy Request Letter")
	})
})
