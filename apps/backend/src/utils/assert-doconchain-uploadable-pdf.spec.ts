import {
	assertDoconchainUploadablePdf,
	pdfFilenameForDoconchainUpload,
} from "./assert-doconchain-uploadable-pdf"

describe("pdfFilenameForDoconchainUpload", () => {
	it("forces a .pdf extension", () => {
		expect(pdfFilenameForDoconchainUpload("Deed of Sale")).toBe("Deed_of_Sale.pdf")
	})

	it("strips quotes that would break multipart Content-Disposition", () => {
		expect(pdfFilenameForDoconchainUpload('Deed of "Sale" Lot 12')).toBe(
			"Deed_of_Sale_Lot_12.pdf"
		)
	})

	it("strips CR/LF that would inject multipart headers", () => {
		expect(pdfFilenameForDoconchainUpload("Deed\rof\nSale")).toBe("Deed_of_Sale.pdf")
	})

	it("falls back when the title is only punctuation", () => {
		expect(pdfFilenameForDoconchainUpload('""')).toBe("document.pdf")
	})
})

describe("assertDoconchainUploadablePdf", () => {
	it("accepts a plain PDF", () => {
		expect(() => assertDoconchainUploadablePdf(Buffer.from("%PDF-1.7\nplain"))).not.toThrow()
	})

	it("rejects empty buffers", () => {
		expect(() => assertDoconchainUploadablePdf(Buffer.alloc(0))).toThrow(/empty/i)
	})

	it("rejects non-PDF magic", () => {
		expect(() => assertDoconchainUploadablePdf(Buffer.from("PK\x03\x04docx"))).toThrow(
			/valid PDF/i
		)
	})

	it("rejects size mismatches", () => {
		expect(() =>
			assertDoconchainUploadablePdf(Buffer.from("%PDF-1.7\n"), { expectedSizeBytes: 999 })
		).toThrow(/incomplete/i)
	})

	it("rejects encrypted PDFs", () => {
		expect(() => assertDoconchainUploadablePdf(Buffer.from("%PDF-1.7\n/Encrypt\n"))).toThrow(
			/password-protected|encrypted/i
		)
	})
})
