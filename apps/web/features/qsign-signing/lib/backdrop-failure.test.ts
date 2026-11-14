import { describe, expect, it } from "vitest"

import {
	backdropFailureHeadline,
	describeBackdropFailure,
	QSIGN_BACKDROP_TIMEOUT_MS,
	QsignBackdropTimeoutError,
	rawPdfBlocked,
} from "./backdrop-failure"

const orpc = (code: string, status: number, dataCode?: string) =>
	Object.assign(new Error("server text that must not be shown"), {
		code,
		status,
		data: dataCode ? { code: dataCode } : undefined,
	})

describe("describeBackdropFailure", () => {
	it.each([
		"PDF_ENCRYPTED",
		"PDF_UNREADABLE",
		"PDF_UNUSUAL_STRUCTURE",
		"PDF_NO_PAGES",
		"BACKDROP_ORIGINAL_UNAVAILABLE",
		"BACKDROP_LAYOUT_PIN_REFUSED",
		"BACKDROP_CERTIFICATE_LAYOUT_OVERFLOW",
		"BACKDROP_PREFILL_FAILED",
		"BACKDROP_COMPOSE_FAILED",
		"BACKDROP_FRAME_FAILED",
		"BACKDROP_FIELD_FAILED",
		"BACKDROP_FAILED",
	])("%s keeps its code and has friendly text that is not the server's", code => {
		const failure = describeBackdropFailure(orpc("BAD_REQUEST", 400, code))
		expect(failure.code).toBe(code)
		expect(failure.detail.length).toBeGreaterThan(10)
		expect(failure.detail).not.toContain("server text")
	})

	it("an unknown backend code keeps the code and gets the generic text", () => {
		const failure = describeBackdropFailure(orpc("BAD_REQUEST", 400, "SOMETHING_NEW"))
		expect(failure.code).toBe("SOMETHING_NEW")
		expect(failure.detail).toBe("The preview could not be prepared. Try again in a moment.")
	})

	it("maps a 401/403, a 404, a network failure and a bad payload to client codes", () => {
		expect(describeBackdropFailure(orpc("UNAUTHORIZED", 401)).code).toBe("BACKDROP_UNAUTHORIZED")
		expect(describeBackdropFailure(orpc("FORBIDDEN", 403)).code).toBe("BACKDROP_UNAUTHORIZED")
		expect(describeBackdropFailure(orpc("NOT_FOUND", 404)).code).toBe("BACKDROP_NOT_FOUND")
		expect(describeBackdropFailure(new TypeError("Failed to fetch")).code).toBe("BACKDROP_NETWORK")
		const decode = Object.assign(new Error("bad base64"), { name: "InvalidCharacterError" })
		expect(describeBackdropFailure(decode).code).toBe("BACKDROP_BAD_RESPONSE")
	})

	it("anything else, including a non-error, is BACKDROP_UNAVAILABLE", () => {
		expect(describeBackdropFailure(new Error("x")).code).toBe("BACKDROP_UNAVAILABLE")
		expect(describeBackdropFailure(null).code).toBe("BACKDROP_UNAVAILABLE")
		expect(describeBackdropFailure("boom").code).toBe("BACKDROP_UNAVAILABLE")
	})

	it("the headline names the code", () => {
		expect(
			backdropFailureHeadline({ code: "BACKDROP_FAILED", detail: "d", rawPdfUsable: true })
		).toBe(
			"Preview unavailable: the notarial frame and certificate page could not be prepared (code BACKDROP_FAILED)."
		)
		expect(
			backdropFailureHeadline({ code: "PDF_ENCRYPTED", detail: "d", rawPdfUsable: false })
		).toBe("Preview unavailable (code PDF_ENCRYPTED).")
	})

	it.each(["PDF_ENCRYPTED", "PDF_UNREADABLE", "PDF_NO_PAGES", "BACKDROP_ORIGINAL_UNAVAILABLE"])(
		"%s blocks the original from the viewer",
		code => {
			expect(rawPdfBlocked(describeBackdropFailure(orpc("BAD_REQUEST", 400, code)))).toBe(true)
		}
	)

	it.each([
		"PDF_UNUSUAL_STRUCTURE",
		"BACKDROP_LAYOUT_PIN_REFUSED",
		"BACKDROP_COMPOSE_FAILED",
		"BACKDROP_FAILED",
		"SOMETHING_NEW",
	])("%s leaves the original pages as the fallback", code => {
		expect(rawPdfBlocked(describeBackdropFailure(orpc("BAD_REQUEST", 400, code)))).toBe(false)
	})

	it("a timeout is BACKDROP_TIMEOUT, apart from a dropped connection, and falls back to the original", () => {
		const timeout = describeBackdropFailure(
			new QsignBackdropTimeoutError(QSIGN_BACKDROP_TIMEOUT_MS)
		)
		expect(timeout.code).toBe("BACKDROP_TIMEOUT")
		expect(rawPdfBlocked(timeout)).toBe(false)
		const aborted = Object.assign(new Error("aborted"), { name: "AbortError" })
		expect(describeBackdropFailure(aborted).code).toBe("BACKDROP_NETWORK")
		expect(rawPdfBlocked(null)).toBe(false)
	})

	it("the timeout is a minute", () => {
		expect(QSIGN_BACKDROP_TIMEOUT_MS).toBe(60_000)
	})
})
