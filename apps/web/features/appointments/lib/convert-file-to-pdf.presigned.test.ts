import { readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PRESIGNED_PDF_NOTICE, ZIP_UPLOAD_MESSAGE } from "@repo/contracts"

import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
	MeetingDocumentConversionError,
	validateMeetingDocumentSourceFile,
} from "./convert-file-to-pdf"
import { PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE, pdfBytesLookEncrypted } from "./pdf-encryption"
import { isPdfByContent, pdfFileHasPriorSignature } from "./presigned-pdf"
import { prepareMeetingDocumentPdf } from "./upload-appointment-file"

const { runAiCompressionAgentClient } = vi.hoisted(() => ({
	runAiCompressionAgentClient: vi.fn(),
}))

vi.mock("@/features/document-compression/lib/ai-compression-agent", () => ({
	runAiCompressionAgentClient,
}))

/** Shared fixtures (see packages/contracts/src/utils/__fixtures__/presigned-pdf/README.md). */
const FIXTURES = join(
	__dirname,
	"../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const bytes = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const fileOf = (fixture: string, name = fixture, type = "application/pdf") =>
	new File([bytes(fixture)], name, { type })

async function fileBytes(file: Blob): Promise<Uint8Array> {
	return new Uint8Array(await file.arrayBuffer())
}

describe("pre-signed PDFs on the web upload path", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.spyOn(console, "warn").mockImplementation(() => {})
		vi.spyOn(console, "error").mockImplementation(() => {})
		runAiCompressionAgentClient.mockImplementation(async (file: File) => ({
			file: new File(["%PDF-1.7 rebuilt"], file.name, { type: "application/pdf" }),
			report: { status: "applied" },
		}))
	})

	it.each([
		["signed-approval.pdf", "application/pdf"],
		["signed-certified-nochange.pdf", "application/pdf"],
		["docusign-like-xrefstream-signed.pdf", "application/pdf"],
		["signed-approval.pdf", "application/octet-stream"],
		["signed-approval.pdf", ""],
	])(
		"uploads %s (%j) byte for byte and never offers it to the compression agent",
		async (fx, type) => {
			const source = fileOf(fx, fx, type)
			const pdf = await ensureMeetingDocumentPdf(source)

			expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
			expect(pdf.type).toBe("application/pdf")
			expect(await fileBytes(pdf)).toEqual(bytes(fx))
			expect(await pdfFileHasPriorSignature(pdf)).toBe(true)
		}
	)

	it("accepts an extension-less signed download by its %PDF bytes (octet-stream or no type)", async () => {
		for (const type of ["application/octet-stream", ""]) {
			const source = fileOf("signed-noext", "signed-noext", type)
			expect(validateMeetingDocumentSourceFile(source)).toBeNull()
			expect(await isPdfByContent(source)).toBe(true)

			const pdf = await prepareMeetingDocumentPdf(source)
			expect(pdf.name).toBe("signed-noext.pdf")
			expect(pdf.type).toBe("application/pdf")
			expect(await fileBytes(pdf)).toEqual(bytes("signed-noext"))
		}
		expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
	})

	it.each(["application/zip", "application/x-zip-compressed", ""])(
		"answers a Dropbox ZIP bundle (%j) with the download-only-the-signed-PDF message",
		async type => {
			const source = fileOf("dropbox-signed-bundle.zip", "dropbox-signed-bundle.zip", type)
			expect(validateMeetingDocumentSourceFile(source)).toBe(ZIP_UPLOAD_MESSAGE)
			await expect(ensureMeetingDocumentPdf(source)).rejects.toThrow(ZIP_UPLOAD_MESSAGE)
			await expect(prepareMeetingDocumentPdf(source)).rejects.toThrow(ZIP_UPLOAD_MESSAGE)
		}
	)

	it("recognises a ZIP by its bytes even when it is named like something else", async () => {
		const source = fileOf("dropbox-signed-bundle.zip", "Agreement", "application/octet-stream")
		await expect(ensureMeetingDocumentPdf(source)).rejects.toThrow(ZIP_UPLOAD_MESSAGE)
		expect(ZIP_UPLOAD_MESSAGE).toMatch(/upload only the signed PDF/)
	})

	it("lets the picker offer .zip so the message can be shown", () => {
		expect(MEETING_DOCUMENT_ACCEPT.split(",")).toEqual(
			expect.arrayContaining([".pdf", ".zip", "application/zip"])
		)
	})

	it.each([
		"enc-owner-aes256.pdf",
		"enc-owner-aes128.pdf",
		"enc-open-password-aes256.pdf",
		"signed-then-encrypted.pdf",
		"xrefstream-enc-owner-aes256.pdf",
		"incremental-over-encrypted.pdf",
	])("still refuses encrypted %s (owner-password-only included)", async fx => {
		const error = await ensureMeetingDocumentPdf(fileOf(fx)).catch((e: unknown) => e)
		expect(error).toBeInstanceOf(MeetingDocumentConversionError)
		expect((error as Error).message).toBe(PASSWORD_PROTECTED_PDF_UPLOAD_MESSAGE)
		expect(runAiCompressionAgentClient).not.toHaveBeenCalled()
	})

	it("no longer refuses a PDF whose page merely mentions /Encrypt", async () => {
		const source = fileOf("mentions-encrypt.pdf")
		expect(pdfBytesLookEncrypted(bytes("mentions-encrypt.pdf"))).toBe(false)
		await expect(ensureMeetingDocumentPdf(source)).resolves.toBeInstanceOf(File)
	})

	it("still offers an unsigned PDF to the compression agent", async () => {
		await ensureMeetingDocumentPdf(fileOf("base.pdf"))
		expect(runAiCompressionAgentClient).toHaveBeenCalledOnce()
		expect(await pdfFileHasPriorSignature(fileOf("base.pdf"))).toBe(false)
	})

	it("exposes the exact notice text", () => {
		expect(PRESIGNED_PDF_NOTICE).toBe(
			"This PDF already has a digital signature. The notarized copy will carry the notarial seal; the original signed file is kept on record."
		)
	})
})
