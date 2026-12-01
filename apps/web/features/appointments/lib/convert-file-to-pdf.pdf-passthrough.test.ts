import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	DOCUMENT_CONVERSION_FAILED_MESSAGE,
	ensureMeetingDocumentPdf,
	MeetingDocumentConversionError,
	PDF_READ_FAILED_MESSAGE,
} from "./convert-file-to-pdf"

const { runAiCompressionAgentClient } = vi.hoisted(() => ({
	runAiCompressionAgentClient: vi.fn(),
}))

vi.mock("@/features/document-compression/lib/ai-compression-agent", () => ({
	runAiCompressionAgentClient,
}))

const PDF_BODY = "%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"

describe("ensureMeetingDocumentPdf PDF pass-through", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.spyOn(console, "warn").mockImplementation(() => {})
		vi.spyOn(console, "error").mockImplementation(() => {})
		runAiCompressionAgentClient.mockImplementation(async (file: File) => ({
			file,
			report: { status: "skipped" },
		}))
	})

	it("uploads the original PDF when the AI Compression Agent throws", async () => {
		runAiCompressionAgentClient.mockRejectedValue(new Error("ChunkLoadError: pdf-lib"))
		const file = new File([PDF_BODY], "affidavit.pdf", { type: "application/pdf" })

		const result = await ensureMeetingDocumentPdf(file)

		expect(result).toBe(file)
	})

	it("never reports a PDF as a conversion failure", async () => {
		runAiCompressionAgentClient.mockRejectedValue(new TypeError("boom"))
		const file = new File([PDF_BODY], "affidavit.pdf", { type: "application/pdf" })

		await expect(ensureMeetingDocumentPdf(file)).resolves.toBe(file)
	})

	it.each([
		["SCAN.PDF", ""],
		["scan.pdf", "application/x-pdf"],
		["scan.pdf", "application/octet-stream"],
	])("accepts %s with MIME %j as a PDF", async (name, type) => {
		const file = new File([PDF_BODY], name, { type })

		const result = await ensureMeetingDocumentPdf(file)

		expect(result.type).toBe("application/pdf")
		expect(result.name.toLowerCase()).toBe(name.toLowerCase())
		expect(runAiCompressionAgentClient).toHaveBeenCalledOnce()
	})

	it("sniffs the %PDF- header when the name and MIME do not say PDF", async () => {
		const file = new File([PDF_BODY], "scan", { type: "application/octet-stream" })

		const result = await ensureMeetingDocumentPdf(file)

		expect(result.name).toBe("scan.pdf")
		expect(result.type).toBe("application/pdf")
	})

	it("still rejects non-PDF unknown files", async () => {
		const file = new File(["hello"], "notes.txt", { type: "text/plain" })

		await expect(ensureMeetingDocumentPdf(file)).rejects.toThrow(
			"Upload a PDF, Word (.docx), or image (JPG/PNG)."
		)
	})

	it("explains unreadable PDFs instead of claiming a conversion failure", async () => {
		const file = new File([PDF_BODY], "locked.pdf", { type: "application/pdf" })
		Object.defineProperty(file, "arrayBuffer", {
			value: () => Promise.reject(new DOMException("unreadable", "NotReadableError")),
		})

		const rejection = ensureMeetingDocumentPdf(file)

		await expect(rejection).rejects.toBeInstanceOf(MeetingDocumentConversionError)
		await expect(ensureMeetingDocumentPdf(file)).rejects.toThrow(PDF_READ_FAILED_MESSAGE)
		const error = await ensureMeetingDocumentPdf(file).catch((e: unknown) => e)
		expect((error as Error).message).not.toBe(DOCUMENT_CONVERSION_FAILED_MESSAGE)
		expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
	})
})
