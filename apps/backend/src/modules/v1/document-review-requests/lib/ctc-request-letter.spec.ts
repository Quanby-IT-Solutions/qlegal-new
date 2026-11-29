import { PDFDocument } from "pdf-lib"
import { hex, pageContent, pageImageCount } from "./ctc-letterhead.test-utils"

import {
	CTC_BLANK_UPLOAD_MESSAGE,
	isBlankUploadCtc,
	newCtcReferenceNo,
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
	describe("isBlankUploadCtc", () => {
		it("refuses a blank upload that asks for a Certified True Copy (RON-127)", () => {
			expect(isBlankUploadCtc([{ notarizationType: "copy_certification" }])).toBe(true)
			expect(isBlankUploadCtc([{}], "copy_certification")).toBe(true)
			expect(
				isBlankUploadCtc([
					{ notarizationType: "acknowledgment" },
					{ notarizationType: "copy_certification" },
				])
			).toBe(true)
		})

		it("lets every other act through", () => {
			expect(isBlankUploadCtc([{ notarizationType: "jurat" }], "acknowledgment")).toBe(false)
			expect(isBlankUploadCtc([{}])).toBe(false)
			expect(CTC_BLANK_UPLOAD_MESSAGE).toMatch(/Notarized documents/)
		})
	})

	it("builds a CTC-<date>-<6 chars> reference number", () => {
		const ref = newCtcReferenceNo(new Date("2026-11-23T03:00:00.000Z"), () => 0)
		expect(ref).toBe("CTC-20261123-AAAAAA")
		expect(newCtcReferenceNo(new Date("2026-11-23T03:00:00.000Z"))).toMatch(
			/^CTC-20261123-[A-Z2-9]{6}$/
		)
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
		// RON-140: the formal letter the principal previewed, on the branded letterhead.
		expect(pageImageCount(pdf, 0)).toBeGreaterThanOrEqual(2)
		const content = pageContent(pdf, 0)
		expect(content).toContain(hex("Ladies and Gentlemen:"))
		expect(content).toContain(hex("Very truly yours,"))
		expect(content).toContain(hex("Signed electronically on"))
	})
})
