import { beforeEach, describe, expect, it, vi } from "vitest"

const { runAiCompressionAgentClient } = vi.hoisted(() => ({
	runAiCompressionAgentClient: vi.fn(),
}))

vi.mock("@/features/document-compression/lib/ai-compression-agent", () => ({
	runAiCompressionAgentClient,
}))

import {
	MeetingDocumentConversionError,
	ensureMeetingDocumentPdf,
} from "./convert-file-to-pdf"
import { PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE } from "./pdf-encryption"

describe("ensureMeetingDocumentPdf password-protected PDFs", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		runAiCompressionAgentClient.mockImplementation(async (file: File) => ({
			file,
			report: { status: "skipped" },
		}))
	})

	it("rejects encrypted PDFs before compression / upload", async () => {
		const file = new File(["%PDF-1.7\n/Encrypt 9 0 R\n"], "Notarized-affidavit-notarized.pdf", {
			type: "application/pdf",
		})

		await expect(ensureMeetingDocumentPdf(file)).rejects.toEqual(
			expect.objectContaining({
				message: PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE,
			})
		)
		await expect(ensureMeetingDocumentPdf(file)).rejects.toBeInstanceOf(
			MeetingDocumentConversionError
		)
		expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
	})

	it("still compresses unlocked PDFs", async () => {
		const file = new File(["%PDF-1.7\nplain content"], "affidavit.pdf", {
			type: "application/pdf",
		})

		await expect(ensureMeetingDocumentPdf(file)).resolves.toBe(file)
		expect(runAiCompressionAgentClient).toHaveBeenCalledOnce()
	})
})
