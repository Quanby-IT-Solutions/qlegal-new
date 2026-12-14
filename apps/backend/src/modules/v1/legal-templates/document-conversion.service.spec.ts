import { PDFDocument, StandardFonts } from "pdf-lib"

import { GotenbergService } from "@/modules/v1/files/gotenberg.service"

import { DocumentConversionService } from "./document-conversion.service"

jest.mock("mammoth", () => ({
	__esModule: true,
	default: {
		extractRawText: jest.fn(),
	},
}))

describe("DocumentConversionService", () => {
	const mammoth = jest.requireMock("mammoth") as {
		default: { extractRawText: jest.Mock }
	}

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("converts a docx buffer to pdf with pdf-lib text layout", async () => {
		mammoth.default.extractRawText.mockResolvedValue({
			value: "Hello buyer\n\nFilled client name",
		})

		const service = new DocumentConversionService()
		const result = await service.convertDocxToPdf(Buffer.from("docx-bytes"))

		expect(result.mimeType).toBe("application/pdf")
		expect(result.buffer.length).toBeGreaterThan(100)
		expect(mammoth.default.extractRawText).toHaveBeenCalled()
		const pdf = await PDFDocument.load(result.buffer)
		expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1)
		await pdf.embedFont(StandardFonts.TimesRoman)
	})

	it("returns a clear error when conversion fails", async () => {
		mammoth.default.extractRawText.mockResolvedValue({ value: "   " })

		const service = new DocumentConversionService()

		await expect(service.convertDocxToPdf(Buffer.from("docx-bytes"))).rejects.toThrow(
			"PDF export is unavailable"
		)
	})

	it("VD-28: uses Gotenberg for DOCX when it is enabled", async () => {
		const gotenberg = new GotenbergService()
		jest.spyOn(gotenberg, "isEnabled").mockReturnValue(true)
		jest.spyOn(gotenberg, "convertToPdf").mockResolvedValue(Buffer.from("%PDF-gotenberg"))
		const service = new DocumentConversionService(gotenberg)
		const result = await service.convertDocxToPdf(Buffer.from("docx-bytes"))
		expect(result.buffer.toString()).toBe("%PDF-gotenberg")
		expect(mammoth.default.extractRawText).not.toHaveBeenCalled()
	})

	it("VD-28: falls back to mammoth + pdf-lib when Gotenberg fails", async () => {
		mammoth.default.extractRawText.mockResolvedValue({ value: "Hello buyer" })
		const gotenberg = new GotenbergService()
		jest.spyOn(gotenberg, "isEnabled").mockReturnValue(true)
		jest.spyOn(gotenberg, "convertToPdf").mockRejectedValue(new Error("timeout"))
		jest.spyOn(gotenberg, "logFailure").mockImplementation(() => undefined)
		const service = new DocumentConversionService(gotenberg)
		const result = await service.convertDocxToPdf(Buffer.from("docx-bytes"))
		expect(result.mimeType).toBe("application/pdf")
		expect(mammoth.default.extractRawText).toHaveBeenCalled()
	})
})
