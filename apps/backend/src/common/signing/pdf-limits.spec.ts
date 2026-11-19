import { Logger } from "@nestjs/common"
import { PDFDocument } from "pdf-lib"

import { PdfSanitizeError } from "@repo/signing"

import { PDF_LIMIT_DEFAULTS, pdfLimits, StepTimeoutError, withTimeout } from "./pdf-limits"
import { pdfSanitizeToHttp, pdfSanitizeToOrpc, sanitizePdfBytes } from "./sanitize-pdf"

async function pdfWithPages(count: number): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	for (let i = 0; i < count; i++) pdf.addPage([595.28, 841.89])
	return pdf.save()
}

const GENEROUS = { maxBytes: 50 * 1024 * 1024, maxPages: 500, sanitizeMs: 30_000 }

async function refusalOf(run: () => Promise<unknown>): Promise<PdfSanitizeError> {
	try {
		await run()
	} catch (error) {
		expect(error).toBeInstanceOf(PdfSanitizeError)
		return error as PdfSanitizeError
	}
	throw new Error("expected a refusal")
}

describe("PDF caps for signing (QUA-631 AC1)", () => {
	afterEach(() => jest.restoreAllMocks())

	describe("pdfLimits", () => {
		it("defaults the size to the platform's largest document upload, and bounds pages and time", () => {
			expect(pdfLimits({})).toEqual(PDF_LIMIT_DEFAULTS)
			expect(PDF_LIMIT_DEFAULTS.maxBytes).toBe(50 * 1024 * 1024)
			expect(PDF_LIMIT_DEFAULTS.maxPages).toBe(500)
			expect(PDF_LIMIT_DEFAULTS.sanitizeMs).toBeGreaterThan(0)
			expect(PDF_LIMIT_DEFAULTS.sealMs).toBeGreaterThan(PDF_LIMIT_DEFAULTS.sanitizeMs)
			// The Supreme Court copy step must fit well inside the seal cap.
			expect(PDF_LIMIT_DEFAULTS.scPdfaMs).toBeLessThan(PDF_LIMIT_DEFAULTS.sealMs)
			expect(pdfLimits({ QSIGN_SC_PDFA_TIMEOUT_MS: "60000" }).scPdfaMs).toBe(60_000)
		})

		it("reads each cap from the environment and ignores a value that is not a positive whole number", () => {
			expect(
				pdfLimits({
					QSIGN_PDF_MAX_BYTES: "1048576",
					QSIGN_PDF_MAX_PAGES: " 120 ",
					QSIGN_PDF_SANITIZE_TIMEOUT_MS: "5000",
					QSIGN_SEAL_TIMEOUT_MS: "9000",
					QSIGN_LOCK_WAIT_MS: "1500",
				})
			).toEqual({
				maxBytes: 1048576,
				maxPages: 120,
				sanitizeMs: 5000,
				sealMs: 9000,
				lockWaitMs: 1500,
			})
			for (const bad of ["0", "-5", "12.5", "ten", "", "1e9"]) {
				expect(pdfLimits({ QSIGN_PDF_MAX_PAGES: bad }).maxPages).toBe(PDF_LIMIT_DEFAULTS.maxPages)
			}
		})
	})

	describe("size cap", () => {
		it("refuses a file over the cap with PDF_TOO_LARGE and a friendly message that names the limit", async () => {
			const bytes = await pdfWithPages(1)
			const error = await refusalOf(() =>
				sanitizePdfBytes(bytes, "upload", { ...GENEROUS, maxBytes: bytes.length - 1 })
			)
			expect(error.pdfCode).toBe("PDF_TOO_LARGE")
			expect(error.message).toMatch(/larger than the \d+ MB limit for signing/)
			expect(error.message).toMatch(/split it into smaller files/i)
		})

		it("accepts a file exactly at the cap", async () => {
			const bytes = await pdfWithPages(1)
			await expect(
				sanitizePdfBytes(bytes, "upload", { ...GENEROUS, maxBytes: bytes.length })
			).resolves.toBeInstanceOf(Uint8Array)
		})

		it("refuses before parsing: a huge non-PDF body is not read past its header", async () => {
			const huge = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(4096, 0x20)])
			const error = await refusalOf(() =>
				sanitizePdfBytes(huge, "backdrop", { ...GENEROUS, maxBytes: 1024 })
			)
			expect(error.pdfCode).toBe("PDF_TOO_LARGE")
		})
	})

	describe("page cap", () => {
		it("refuses a file over the page cap with PDF_TOO_MANY_PAGES, and accepts one at the cap", async () => {
			const bytes = await pdfWithPages(6)
			const error = await refusalOf(() =>
				sanitizePdfBytes(bytes, "complete", { ...GENEROUS, maxPages: 5 })
			)
			expect(error.pdfCode).toBe("PDF_TOO_MANY_PAGES")
			expect(error.message).toBe(
				"This file has more than 5 pages, which is the limit for signing. Split it into smaller files and re-upload."
			)
			await expect(
				sanitizePdfBytes(bytes, "complete", { ...GENEROUS, maxPages: 6 })
			).resolves.toBeInstanceOf(Uint8Array)
		})
	})

	describe("time cap", () => {
		it("refuses a repair that runs past the cap with PDF_TOO_SLOW, and logs the code, not the file", async () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
			const bytes = await pdfWithPages(300)
			const error = await refusalOf(() =>
				sanitizePdfBytes(bytes, "complete", { ...GENEROUS, sanitizeMs: 1 })
			)
			expect(error.pdfCode).toBe("PDF_TOO_SLOW")
			expect(error.message).toMatch(/took too long to prepare for signing/)
			const line = String(warn.mock.calls.at(-1)?.[0])
			expect(line).toContain("complete")
			expect(line).toContain("PDF_TOO_SLOW")
		})

		it("withTimeout settles with the work when it is fast, and rejects with StepTimeoutError when it is not", async () => {
			await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7)
			const never = new Promise<never>(() => undefined)
			await expect(withTimeout(never, 20)).rejects.toBeInstanceOf(StepTimeoutError)
		})

		it("swallows the abandoned work's own failure, so it cannot become an unhandled rejection", async () => {
			const unhandled = jest.fn()
			process.on("unhandledRejection", unhandled)
			const late = new Promise<never>((_, reject) =>
				setTimeout(() => reject(new Error("late")), 40)
			)
			await expect(withTimeout(late, 5)).rejects.toBeInstanceOf(StepTimeoutError)
			await new Promise(resolve => setTimeout(resolve, 80))
			process.off("unhandledRejection", unhandled)
			expect(unhandled).not.toHaveBeenCalled()
		})
	})

	it("each cap leaves as a 400 with its code, for HTTP and for oRPC", async () => {
		const bytes = await pdfWithPages(3)
		const cases = [
			["PDF_TOO_LARGE", { ...GENEROUS, maxBytes: 10 }],
			["PDF_TOO_MANY_PAGES", { ...GENEROUS, maxPages: 2 }],
			["PDF_TOO_SLOW", { ...GENEROUS, sanitizeMs: 1 }],
		] as const
		for (const [code, limits] of cases) {
			const input = code === "PDF_TOO_SLOW" ? await pdfWithPages(300) : bytes
			const error = await refusalOf(() => sanitizePdfBytes(input, "upload", limits))
			expect(error.pdfCode).toBe(code)
			const http = pdfSanitizeToHttp(error)
			expect(http.getStatus()).toBe(400)
			expect(http.getResponse()).toEqual({ code, message: error.message })
			const orpc = pdfSanitizeToOrpc(error)
			expect(orpc).toMatchObject({ code: "BAD_REQUEST", status: 400, message: error.message })
			expect(orpc.data).toEqual({ code })
		}
	})
})
