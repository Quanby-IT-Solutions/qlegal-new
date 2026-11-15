import { ORPCError } from "@orpc/client"
import { describe, expect, it } from "vitest"

import {
	backdropFailureHeadline,
	describeBackdropFailure,
	QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS,
	QSIGN_BACKDROP_TIMEOUT_MS,
	QsignBackdropTimeoutError,
	rawPdfBlocked,
	resolveQsignBackdropTimeoutMs,
} from "./backdrop-failure"
import { proxyResetResponse, realProxyResetError } from "./proxy-reset-error.test-support"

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

	it("the default cap is 25 s, under the ~30 s proxy limit", () => {
		expect(QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS).toBe(25_000)
		expect(QSIGN_BACKDROP_TIMEOUT_MS).toBe(25_000)
	})

	it("the headline for a timeout says it took too long and to try again", () => {
		const failure = describeBackdropFailure(new QsignBackdropTimeoutError(25_000))
		const headline = backdropFailureHeadline(failure)
		expect(headline).toContain("took too long")
		expect(headline).toContain("Try again")
		expect(headline).toContain("BACKDROP_TIMEOUT")
		expect(failure.detail).toContain("took too long")
		expect(failure.detail).toContain("Try again")
	})
})

describe("describeBackdropFailure: a request the server never got to answer", () => {
	const proxyError = (status: number, body?: unknown, contentType = "text/plain") =>
		new ORPCError(
			status === 502 ? "BAD_GATEWAY" : status === 504 ? "GATEWAY_TIMEOUT" : "INTERNAL_SERVER_ERROR",
			{
				status,
				message: "Internal Server Error",
				data: {
					...(body === undefined ? {} : { body }),
					status,
					headers: { "content-type": contentType },
				},
			}
		)

	it("a plain-text 500 (the Next proxy after its upstream limit) is BACKDROP_TIMEOUT", () => {
		const failure = describeBackdropFailure(proxyError(500, "Internal Server Error"))
		expect(failure.code).toBe("BACKDROP_TIMEOUT")
		expect(failure.rawPdfUsable).toBe(true)
	})

	it("a 500 with no body at all is BACKDROP_TIMEOUT", () => {
		expect(describeBackdropFailure(proxyError(500)).code).toBe("BACKDROP_TIMEOUT")
		expect(describeBackdropFailure(proxyError(500, "")).code).toBe("BACKDROP_TIMEOUT")
	})

	it.each([502, 503, 504])("a %i gateway answer is BACKDROP_TIMEOUT, whatever its body", status => {
		expect(describeBackdropFailure(proxyError(status, {}, "text/html")).code).toBe(
			"BACKDROP_TIMEOUT"
		)
		expect(describeBackdropFailure(orpc("BAD_GATEWAY", status)).code).toBe("BACKDROP_TIMEOUT")
	})

	it.each([
		["a socket hang up", new Error("socket hang up")],
		["an ECONNRESET message", new Error("read ECONNRESET")],
		[
			"a fetch failure caused by a reset socket",
			Object.assign(new TypeError("fetch failed"), {
				cause: Object.assign(new Error("other side closed"), { code: "ECONNRESET" }),
			}),
		],
		[
			"a fetch failure whose cause says socket hang up",
			Object.assign(new TypeError("fetch failed"), { cause: new Error("socket hang up") }),
		],
	])("%s is BACKDROP_TIMEOUT", (_label, error) => {
		expect(describeBackdropFailure(error).code).toBe("BACKDROP_TIMEOUT")
	})

	it("a typed code on a 500 keeps its code exactly", () => {
		const typed = new ORPCError("INTERNAL_SERVER_ERROR", {
			status: 500,
			message: "x",
			data: { code: "PDF_ENCRYPTED" },
		})
		const failure = describeBackdropFailure(typed)
		expect(failure.code).toBe("PDF_ENCRYPTED")
		expect(failure.rawPdfUsable).toBe(false)
		expect(
			describeBackdropFailure(orpc("INTERNAL_SERVER_ERROR", 500, "BACKDROP_COMPOSE_FAILED")).code
		).toBe("BACKDROP_COMPOSE_FAILED")
		// Even a 502 carrying a typed code keeps it.
		expect(describeBackdropFailure(orpc("BAD_GATEWAY", 502, "BACKDROP_FAILED")).code).toBe(
			"BACKDROP_FAILED"
		)
	})

	it("a JSON 500 with no typed code stays BACKDROP_UNAVAILABLE", () => {
		expect(describeBackdropFailure(orpc("INTERNAL_SERVER_ERROR", 500)).code).toBe(
			"BACKDROP_UNAVAILABLE"
		)
	})

	it("a genuine offline or fetch failure stays BACKDROP_NETWORK", () => {
		expect(describeBackdropFailure(new TypeError("Failed to fetch")).code).toBe("BACKDROP_NETWORK")
		expect(
			describeBackdropFailure(
				Object.assign(new TypeError("fetch failed"), {
					cause: new Error("getaddrinfo ENOTFOUND api"),
				})
			).code
		).toBe("BACKDROP_NETWORK")
		expect(
			describeBackdropFailure(Object.assign(new Error("aborted"), { name: "AbortError" })).code
		).toBe("BACKDROP_NETWORK")
	})

	it("401, 403 and 404 are not mistaken for a timeout", () => {
		expect(describeBackdropFailure(proxyError(401, "Unauthorized")).code).toBe(
			"BACKDROP_UNAUTHORIZED"
		)
		expect(describeBackdropFailure(proxyError(404, "Not Found")).code).toBe("BACKDROP_NOT_FOUND")
	})
})

describe("resolveQsignBackdropTimeoutMs", () => {
	it("defaults to 25 s when unset or blank", () => {
		expect(resolveQsignBackdropTimeoutMs(undefined)).toBe(25_000)
		expect(resolveQsignBackdropTimeoutMs(null)).toBe(25_000)
		expect(resolveQsignBackdropTimeoutMs("")).toBe(25_000)
		expect(resolveQsignBackdropTimeoutMs("   ")).toBe(25_000)
	})

	it("uses a positive number, as a string or a number", () => {
		expect(resolveQsignBackdropTimeoutMs("12000")).toBe(12_000)
		expect(resolveQsignBackdropTimeoutMs(" 40000 ")).toBe(40_000)
		expect(resolveQsignBackdropTimeoutMs(9_000)).toBe(9_000)
	})

	it.each(["abc", "0", "-1", "NaN", "Infinity", "12s", 0, -50, Number.NaN])(
		"ignores the invalid value %j",
		raw => {
			expect(resolveQsignBackdropTimeoutMs(raw)).toBe(25_000)
		}
	)
})

describe("describeBackdropFailure: the proxy's bare 500 after an upstream reset", () => {
	it("the real oRPC client turns it into an error with no status and no data", async () => {
		const response = proxyResetResponse()
		expect(response.status).toBe(500)
		expect(response.headers.has("content-type")).toBe(false)

		const error = (await realProxyResetError()) as Error & { status?: unknown; data?: unknown }
		expect(error).toBeInstanceOf(Error)
		expect(error.message).toMatch(/^Cannot parse response body/)
		expect(error.status).toBeUndefined()
		expect(error.data).toBeUndefined()
		expect(error).not.toBeInstanceOf(ORPCError)
	})

	it("maps that exact error to BACKDROP_TIMEOUT, with the original pages usable", async () => {
		const failure = describeBackdropFailure(await realProxyResetError())
		expect(failure.code).toBe("BACKDROP_TIMEOUT")
		expect(failure.rawPdfUsable).toBe(true)
	})

	it("only an unreadable body without a status is mapped; the same words with a status are not", () => {
		const unreadable = new Error(
			"Cannot parse response body, please check the response body and content-type."
		)
		expect(describeBackdropFailure(unreadable).code).toBe("BACKDROP_TIMEOUT")
		expect(
			describeBackdropFailure(Object.assign(new Error(unreadable.message), { status: 404 })).code
		).toBe("BACKDROP_NOT_FOUND")
		expect(describeBackdropFailure(new Error("Invalid OpenAPI response format.")).code).toBe(
			"BACKDROP_UNAVAILABLE"
		)
	})

	it("an abort the timer did not cause stays BACKDROP_NETWORK; the timer's own abort is a timeout", () => {
		const cancelled = Object.assign(new Error("This operation was aborted"), { name: "AbortError" })
		expect(describeBackdropFailure(cancelled).code).toBe("BACKDROP_NETWORK")
		expect(describeBackdropFailure(new QsignBackdropTimeoutError(25_000)).code).toBe(
			"BACKDROP_TIMEOUT"
		)
	})
})
