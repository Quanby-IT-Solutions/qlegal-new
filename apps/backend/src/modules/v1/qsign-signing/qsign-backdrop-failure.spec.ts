import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { CertificateLayoutOverflowError, NotarialRenderError } from "@repo/notarial-pdf"
import { PdfSanitizeError } from "@repo/signing"

import { backdropFailure, backdropStep, type BackdropStep } from "./qsign-backdrop-failure"

const SECRET = "SECRET-DOCUMENT-TEXT-123"

describe("backdropFailure", () => {
	let warn: jest.SpyInstance
	let error: jest.SpyInstance

	beforeEach(() => {
		warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
	})
	afterEach(() => jest.restoreAllMocks())

	const lines = () =>
		[...warn.mock.calls, ...error.mock.calls].map(call => String(call[0])).join("\n")

	it.each([
		["read", "BACKDROP_ORIGINAL_UNAVAILABLE"],
		["prefill", "BACKDROP_PREFILL_FAILED"],
		["layout", "BACKDROP_LAYOUT_PIN_REFUSED"],
		["compose", "BACKDROP_COMPOSE_FAILED"],
		["frame", "BACKDROP_FRAME_FAILED"],
		["field", "BACKDROP_FIELD_FAILED"],
	] as const)(
		"a bare error at %s leaves as a typed 500 with %s, logged without its message",
		(step, code) => {
			const typed = backdropFailure(step as BackdropStep, new Error(SECRET), "quicksign")
			expect(typed).toBeInstanceOf(ORPCError)
			expect(typed).toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500, data: { code } })
			expect(typed.message).not.toContain(SECRET)
			expect(error).toHaveBeenCalledTimes(1)
			expect(lines()).toContain(`Backdrop failed [${code}] at ${step}: Error (quicksign)`)
			expect(lines()).not.toContain(SECRET)
		}
	)

	it("a bare error at the load/sanitize steps gets the generic BACKDROP_FAILED, never a PDF_* code", () => {
		for (const step of ["sanitize", "load"] as const) {
			expect(backdropFailure(step, new Error(SECRET), "meeting").data.code).toBe("BACKDROP_FAILED")
		}
	})

	it("an ORPCError without a code keeps its status and message and gains the step's code", () => {
		const pin = new ORPCError("CONFLICT", { message: "The notary signature field does not match." })
		const typed = backdropFailure("layout", pin, "quicksign")
		expect(typed).toMatchObject({
			code: "CONFLICT",
			status: 409,
			message: "The notary signature field does not match.",
			data: { code: "BACKDROP_LAYOUT_PIN_REFUSED" },
		})
		const missing = backdropFailure(
			"read",
			new ORPCError("NOT_FOUND", { message: "gone" }),
			"quicksign"
		)
		expect(missing).toMatchObject({ status: 404, data: { code: "BACKDROP_ORIGINAL_UNAVAILABLE" } })
		expect(warn).toHaveBeenCalledTimes(2)
		expect(error).not.toHaveBeenCalled()
		expect(lines()).toContain(
			"Backdrop failed [BACKDROP_LAYOUT_PIN_REFUSED] at layout: ORPCError CONFLICT"
		)
	})

	it("an ORPCError that already has a code is passed through untouched", () => {
		const own = new ORPCError("BAD_REQUEST", { message: "x", data: { code: "PDF_NO_PAGES" } })
		expect(backdropFailure("load", own, "quicksign")).toBe(own)
	})

	it.each(["PDF_ENCRYPTED", "PDF_UNREADABLE", "PDF_UNUSUAL_STRUCTURE"] as const)(
		"a sanitize refusal %s is a 400 with that code",
		code => {
			const typed = backdropFailure("sanitize", new PdfSanitizeError(code), "quicksign")
			expect(typed).toMatchObject({ code: "BAD_REQUEST", status: 400, data: { code } })
			expect(lines()).toContain(`Backdrop failed [${code}] at sanitize: PdfSanitizeError`)
		}
	)

	it("a certificate layout overflow is a 422 with BACKDROP_CERTIFICATE_LAYOUT_OVERFLOW", () => {
		const overflow = new CertificateLayoutOverflowError({
			edge: "signature box",
			edgeT: 900,
			limitT: 800,
			detail: SECRET,
		})
		const typed = backdropFailure("compose", overflow, "quicksign")
		expect(typed).toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			status: 422,
			data: { code: "BACKDROP_CERTIFICATE_LAYOUT_OVERFLOW" },
		})
		expect(typed.message).not.toContain(SECRET)
		expect(lines()).toContain("NotarialRenderError LAYOUT_OVERFLOW")
		expect(lines()).not.toContain(SECRET)
	})

	it("any other render error is a 422 with the step's code", () => {
		const typed = backdropFailure("frame", new NotarialRenderError(SECRET), "quicksign")
		expect(typed).toMatchObject({ status: 422, data: { code: "BACKDROP_FRAME_FAILED" } })
		expect(lines()).not.toContain(SECRET)
	})

	it("backdropStep returns the value, and turns a throw into the typed error", async () => {
		await expect(backdropStep("read", "quicksign", async () => 7)).resolves.toBe(7)
		await expect(
			backdropStep("prefill", "meeting", () => {
				throw new Error(SECRET)
			})
		).rejects.toMatchObject({ status: 500, data: { code: "BACKDROP_PREFILL_FAILED" } })
		expect(lines()).toContain("at prefill: Error (meeting)")
	})
})
