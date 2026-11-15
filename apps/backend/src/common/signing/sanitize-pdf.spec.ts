import { Logger } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { PdfSanitizeError } from "@repo/signing"

import { pdfSanitizeToHttp, pdfSanitizeToOrpc, sanitizePdfBytes } from "./sanitize-pdf"

const FIXTURES = join(__dirname, "../../../../../packages/signing/src/__fixtures__/pdf-structure")
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, `${name}.pdf`)))

describe("sanitizePdfBytes (QUA-629)", () => {
	afterEach(() => jest.restoreAllMocks())

	it("gives the upload, the backdrop and Complete the same bytes", async () => {
		const raw = fixture("pdflib-default-xref-stream")
		const [upload, backdrop, complete] = await Promise.all([
			sanitizePdfBytes(raw, "upload"),
			sanitizePdfBytes(raw, "backdrop"),
			sanitizePdfBytes(raw, "complete"),
		])
		expect(Buffer.from(backdrop).equals(Buffer.from(upload))).toBe(true)
		expect(Buffer.from(complete).equals(Buffer.from(upload))).toBe(true)
		// Complete on an already-uploaded (sanitized) file reads the same document again.
		expect(
			Buffer.from(await sanitizePdfBytes(upload, "complete")).equals(Buffer.from(upload))
		).toBe(true)
	})

	it("logs the stage and code on a refusal, with no document text", async () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		await expect(
			sanitizePdfBytes(fixture("garbage-trailer-after-eof"), "upload")
		).rejects.toBeInstanceOf(PdfSanitizeError)
		const line = String(warn.mock.calls[0]?.[0])
		expect(line).toContain("upload")
		expect(line).toContain("PDF_UNREADABLE")
		expect(line).not.toContain("anonymous")
		expect(line).not.toContain("ChatGPT")
	})

	it("repairs a valid file with an unusual structure instead of refusing it (QUA-653)", async () => {
		const raw = fixture("incremental-root-generation-1-with-trans")
		const [upload, backdrop, complete] = await Promise.all([
			sanitizePdfBytes(raw, "upload"),
			sanitizePdfBytes(raw, "backdrop"),
			sanitizePdfBytes(raw, "complete"),
		])
		expect(Buffer.from(backdrop).equals(Buffer.from(upload))).toBe(true)
		expect(Buffer.from(complete).equals(Buffer.from(upload))).toBe(true)
		expect(
			Buffer.from(await sanitizePdfBytes(upload, "complete")).equals(Buffer.from(upload))
		).toBe(true)
	})

	it("maps to a 400 with code and message for HTTP, and for oRPC", async () => {
		const error = await sanitizePdfBytes(fixture("root-value-is-info-keys"), "complete").then(
			() => null,
			(caught: unknown) => caught as PdfSanitizeError
		)
		expect(error).toBeInstanceOf(PdfSanitizeError)
		const http = pdfSanitizeToHttp(error!)
		expect(http.getStatus()).toBe(400)
		expect(http.getResponse()).toEqual({ code: "PDF_UNREADABLE", message: error!.message })
		const orpc = pdfSanitizeToOrpc(error!)
		expect(orpc.code).toBe("BAD_REQUEST")
		expect(orpc.status).toBe(400)
		expect(orpc.message).toBe(error!.message)
		expect(orpc.data).toEqual({ code: "PDF_UNREADABLE" })
	})
})
