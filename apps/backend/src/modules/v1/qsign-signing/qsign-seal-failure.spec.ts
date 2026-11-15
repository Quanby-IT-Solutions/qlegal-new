import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { NotarialRenderError } from "@repo/notarial-pdf"
import { PdfSanitizeError } from "@repo/signing"

import { StepTimeoutError } from "@/common/signing/pdf-limits"

import {
	isLockTimeout,
	SIGNING_BUSY,
	SIGNING_BUSY_MESSAGE,
	signingBusy,
} from "./qsign-lock-timeout"
import {
	displayFileName,
	SEAL_FAILED,
	SEAL_TIMEOUT,
	SEAL_TIMEOUT_MESSAGE,
	sealFailure,
} from "./qsign-seal-failure"

jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))

const FILE = { projectId: "project-1", title: "Deed of Sale.pdf" }
const SECRET = "TIN 123-456-789 appears in the document text"

describe("which file failed, and why (QUA-631 AC5)", () => {
	afterEach(() => jest.restoreAllMocks())

	it("keeps the code, status and message a step raised, and adds the file name", () => {
		const raised = new ORPCError("UNPROCESSABLE_CONTENT", {
			message: "Add your notary signature in your ENP profile before completing.",
			data: { code: "NOTARY_SIGNATURE_MISSING" },
		})
		const failure = sealFailure(raised, FILE)
		expect(failure).toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			status: 422,
			message: "Add your notary signature in your ENP profile before completing.",
		})
		expect(failure.data).toEqual({ code: "NOTARY_SIGNATURE_MISSING", fileName: "Deed of Sale.pdf" })
	})

	it("turns a PDF refusal into a 400 with its PDF_* code and the file name", () => {
		const failure = sealFailure(new PdfSanitizeError("PDF_TOO_MANY_PAGES"), FILE)
		expect(failure).toMatchObject({ code: "BAD_REQUEST", status: 400 })
		expect(failure.data).toEqual({ code: "PDF_TOO_MANY_PAGES", fileName: "Deed of Sale.pdf" })
		expect(failure.message).toMatch(/pages/)
	})

	it("turns a timeout into SEAL_TIMEOUT with a friendly message, and logs no file name", () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const failure = sealFailure(new StepTimeoutError(5000), FILE)
		expect(failure).toMatchObject({ code: "UNPROCESSABLE_CONTENT", status: 422 })
		expect(failure.message).toBe(SEAL_TIMEOUT_MESSAGE)
		expect(failure.data).toEqual({ code: SEAL_TIMEOUT, fileName: "Deed of Sale.pdf" })
		const line = String(warn.mock.calls[0]?.[0])
		expect(line).toContain("project-1")
		expect(line).toContain("5000 ms")
		expect(line).not.toContain("Deed of Sale")
	})

	it("turns a render error into a 422 that names the file", () => {
		const failure = sealFailure(
			new NotarialRenderError("too long", { code: "LAYOUT_OVERFLOW" }),
			FILE
		)
		expect(failure).toMatchObject({ code: "UNPROCESSABLE_CONTENT", status: 422 })
		expect(failure.data).toMatchObject({ fileName: "Deed of Sale.pdf" })
	})

	it("turns a bare error into SEAL_FAILED with a plain message, and logs only its class", () => {
		const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		const failure = sealFailure(new TypeError(SECRET), FILE)
		expect(failure).toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500 })
		expect(failure.message).toBe("Notario.PH by Qlegal could not seal this document.")
		expect(failure.data).toEqual({ code: SEAL_FAILED, fileName: "Deed of Sale.pdf" })
		const line = String(error.mock.calls[0]?.[0])
		expect(line).toContain("TypeError")
		expect(line).toContain("project-1")
		expect(JSON.stringify(failure)).not.toContain(SECRET)
		expect(line).not.toContain(SECRET)
		expect(line).not.toContain("Deed of Sale")
	})

	it("shows a safe one-line name: no control characters, bounded, absent when empty", () => {
		expect(displayFileName("  Deed\n\tof   Sale\u0000.pdf ")).toBe("Deed of Sale .pdf")
		expect(displayFileName("x".repeat(300))).toHaveLength(120)
		expect(displayFileName("   ")).toBeNull()
		expect(displayFileName(null)).toBeNull()
		const failure = sealFailure(new PdfSanitizeError("PDF_ENCRYPTED"), {
			projectId: "p",
			title: "",
		})
		expect(failure.data).toEqual({ code: "PDF_ENCRYPTED" })
	})
})

describe("a ceremony that waits too long for a lock (QUA-631 AC3)", () => {
	it("recognises Postgres lock_timeout however the driver wrapped it", () => {
		expect(isLockTimeout(Object.assign(new Error("x"), { code: "55P03" }))).toBe(true)
		expect(isLockTimeout(new Error("outer", { cause: { code: "55P03" } }))).toBe(true)
		expect(
			isLockTimeout(new Error("outer", { cause: new Error("inner", { cause: { code: "55P03" } }) }))
		).toBe(true)
		expect(isLockTimeout(Object.assign(new Error("x"), { code: "23505" }))).toBe(false)
		expect(isLockTimeout("55P03")).toBe(false)
		expect(isLockTimeout(null)).toBe(false)
	})

	it("is a 409 with SIGNING_BUSY and a message that says to try again", () => {
		const busy = signingBusy()
		expect(busy).toMatchObject({ code: "CONFLICT", status: 409, message: SIGNING_BUSY_MESSAGE })
		expect(busy.data).toEqual({ code: SIGNING_BUSY })
		expect(SIGNING_BUSY_MESSAGE).toMatch(/try again/i)
	})
})
