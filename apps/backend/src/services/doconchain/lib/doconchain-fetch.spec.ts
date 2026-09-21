// `@t3-oss/env-core` is ESM and jest cannot transform it, so env.config is mocked —
// the same approach document-signing.contract.spec.ts already uses.
jest.mock("@/config/env.config", () => ({
	env: { DOCONCHAIN_TIMEOUT_MS: 8_000 },
}))

import { dcFetch } from "./doconchain-fetch"

describe("every DocOnChain call has a ceiling", () => {
	const realFetch = global.fetch

	afterEach(() => {
		global.fetch = realFetch
		jest.restoreAllMocks()
	})

	it("passes a normal response straight through", async () => {
		const response = new Response("{}", { status: 200 })
		global.fetch = jest.fn().mockResolvedValue(response) as unknown as typeof fetch

		await expect(dcFetch("https://dc.test/api/v2/projects")).resolves.toBe(response)
	})

	it("attaches a timeout signal when the caller supplies none", async () => {
		const spy = jest.fn().mockResolvedValue(new Response("{}"))
		global.fetch = spy as unknown as typeof fetch

		await dcFetch("https://dc.test/api/v2/projects", { method: "POST" })

		const init = spy.mock.calls[0][1] as RequestInit
		expect(init.method).toBe("POST")
		expect(init.signal).toBeInstanceOf(AbortSignal)
	})

	it("leaves a caller's own signal alone", async () => {
		const controller = new AbortController()
		const spy = jest.fn().mockResolvedValue(new Response("{}"))
		global.fetch = spy as unknown as typeof fetch

		await dcFetch("https://dc.test/x", { signal: controller.signal })

		expect((spy.mock.calls[0][1] as RequestInit).signal).toBe(controller.signal)
	})

	it("names DocOnChain and the budget when the vendor stalls", async () => {
		// What `AbortSignal.timeout` actually raises. On its own it says nothing about who
		// timed out, which is how a stalled vendor came to read as a slow phone.
		const timeout = new Error("The operation was aborted due to timeout")
		timeout.name = "TimeoutError"
		global.fetch = jest.fn().mockRejectedValue(timeout) as unknown as typeof fetch

		await expect(
			dcFetch("https://dc.test/api/v2/generate/token")
		).rejects.toThrow(/DocOnChain did not respond within 8000ms/)

		await expect(dcFetch("https://dc.test/api/v2/generate/token")).rejects.toThrow(
			/api\/v2\/generate\/token/
		)
	})

	it("says the caller is not the one at fault", async () => {
		const timeout = new Error("aborted")
		timeout.name = "TimeoutError"
		global.fetch = jest.fn().mockRejectedValue(timeout) as unknown as typeof fetch

		await expect(dcFetch("https://dc.test/x")).rejects.toThrow(/not the caller/)
	})

	it("does not disguise a real network error as a timeout", async () => {
		const refused = new Error("ECONNREFUSED")
		global.fetch = jest.fn().mockRejectedValue(refused) as unknown as typeof fetch

		// Rethrown untouched: a refusal is a different fault with a different fix, and
		// relabelling it would repeat the mistake this module exists to correct.
		await expect(dcFetch("https://dc.test/x")).rejects.toThrow("ECONNREFUSED")
	})
})
