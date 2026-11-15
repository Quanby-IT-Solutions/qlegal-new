import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { proxyResetResponse } from "./proxy-reset-error.test-support"
import { loadQsignNotarialBackdropOutcome } from "./signing-ui-data-source"

/**
 * The real oRPC client and link, with only `fetch` replaced, so the failure the page maps is the
 * error oRPC actually builds from the HTTP response (QUA-651), not a hand-made look-alike.
 */
const scope = { kind: "quicksign" as const, quicksignProjectId: "qs-1" }

/** The abort signal oRPC attaches to the `Request` it hands to `fetch`. */
function signalOf(input: unknown, init?: RequestInit): AbortSignal | undefined {
	return init?.signal ?? (input instanceof Request ? input.signal : undefined)
}

function stubFetch(handler: (signal?: AbortSignal) => Response | Promise<Response>) {
	const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) =>
		handler(signalOf(input, init))
	)
	vi.stubGlobal("fetch", fetchMock)
	return fetchMock
}

describe("loadQsignNotarialBackdropOutcome through the real oRPC client", () => {
	beforeEach(() => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined)
	})
	afterEach(() => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it("a text/plain 500 is BACKDROP_TIMEOUT with the original usable", async () => {
		stubFetch(
			() =>
				new Response("Internal Server Error", {
					status: 500,
					headers: { "content-type": "text/plain" },
				})
		)
		const outcome = await loadQsignNotarialBackdropOutcome(scope)
		expect(outcome.backdrop).toBeNull()
		expect(outcome.failure?.code).toBe("BACKDROP_TIMEOUT")
		expect(outcome.failure?.rawPdfUsable).toBe(true)
	})

	it("the proxy's bare 500 with no content-type (upstream ECONNRESET) is BACKDROP_TIMEOUT, not BACKDROP_UNAVAILABLE", async () => {
		stubFetch(() => proxyResetResponse())
		const outcome = await loadQsignNotarialBackdropOutcome(scope)
		expect(outcome.backdrop).toBeNull()
		expect(outcome.failure?.code).toBe("BACKDROP_TIMEOUT")
		expect(outcome.failure?.rawPdfUsable).toBe(true)
	})

	it("a request cancelled by something other than the timer is BACKDROP_NETWORK", async () => {
		stubFetch(() => {
			throw new DOMException("The operation was aborted.", "AbortError")
		})
		const outcome = await loadQsignNotarialBackdropOutcome(scope)
		expect(outcome.failure?.code).toBe("BACKDROP_NETWORK")
	})

	it("a bodyless 500 and an HTML 504 are BACKDROP_TIMEOUT", async () => {
		stubFetch(() => new Response(null, { status: 500 }))
		expect((await loadQsignNotarialBackdropOutcome(scope)).failure?.code).toBe("BACKDROP_TIMEOUT")
		stubFetch(
			() =>
				new Response("<html>504</html>", { status: 504, headers: { "content-type": "text/html" } })
		)
		expect((await loadQsignNotarialBackdropOutcome(scope)).failure?.code).toBe("BACKDROP_TIMEOUT")
	})

	it("a reset socket is BACKDROP_TIMEOUT, a plain offline failure is BACKDROP_NETWORK", async () => {
		stubFetch(() => {
			throw Object.assign(new TypeError("fetch failed"), {
				cause: Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }),
			})
		})
		expect((await loadQsignNotarialBackdropOutcome(scope)).failure?.code).toBe("BACKDROP_TIMEOUT")
		stubFetch(() => {
			throw new TypeError("Failed to fetch")
		})
		expect((await loadQsignNotarialBackdropOutcome(scope)).failure?.code).toBe("BACKDROP_NETWORK")
	})

	it("a JSON 500 with a typed code keeps its code and blocks the raw PDF when it must", async () => {
		stubFetch(
			() =>
				new Response(
					JSON.stringify({
						defined: false,
						code: "INTERNAL_SERVER_ERROR",
						status: 500,
						message: "server text",
						data: { code: "PDF_ENCRYPTED" },
					}),
					{ status: 500, headers: { "content-type": "application/json" } }
				)
		)
		const outcome = await loadQsignNotarialBackdropOutcome(scope)
		expect(outcome.failure?.code).toBe("PDF_ENCRYPTED")
		expect(outcome.failure?.rawPdfUsable).toBe(false)
	})

	it("aborts a request that never answers at 25 s by default", async () => {
		// Only the cap's timer is faked; oRPC's own async plumbing keeps running on real ticks.
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
		let signal: AbortSignal | undefined
		stubFetch(requestSignal => {
			signal = requestSignal
			return new Promise<Response>(() => undefined)
		})
		let settled = false
		const pending = loadQsignNotarialBackdropOutcome(scope).then(outcome => {
			settled = true
			return outcome
		})
		// vi.waitFor would step the faked clock; wait on real ticks until fetch has been called.
		for (let tick = 0; tick < 200 && !signal; tick += 1) {
			await new Promise(resolve => setImmediate(resolve))
		}
		expect(signal).toBeDefined()
		await vi.advanceTimersByTimeAsync(24_999)
		expect(settled).toBe(false)
		expect(signal?.aborted).toBe(false)
		await vi.advanceTimersByTimeAsync(1)
		const outcome = await pending
		expect(signal?.aborted).toBe(true)
		expect(outcome.failure?.code).toBe("BACKDROP_TIMEOUT")
	})

	it("an explicit timeoutMs option wins over the default", async () => {
		vi.useFakeTimers()
		stubFetch(() => new Promise<Response>(() => undefined))
		const pending = loadQsignNotarialBackdropOutcome(scope, { timeoutMs: 1_000 })
		await vi.advanceTimersByTimeAsync(1_000)
		expect((await pending).failure?.code).toBe("BACKDROP_TIMEOUT")
	})
})
