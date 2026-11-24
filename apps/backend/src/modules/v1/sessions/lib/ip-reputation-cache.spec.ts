import { createIpReputationCache } from "./ip-reputation-cache"

interface Probe {
	checked: boolean
	tag: string
}

function cacheFor(ttlMs?: number) {
	return createIpReputationCache<Probe>({ isCacheable: value => value.checked, ttlMs })
}

describe("createIpReputationCache", () => {
	afterEach(() => {
		jest.useRealTimers()
	})

	it("re-runs the lookup once the TTL has elapsed", async () => {
		jest.useFakeTimers()
		const cache = cacheFor(60_000)
		const load = jest
			.fn<Promise<Probe>, []>()
			.mockResolvedValueOnce({ checked: true, tag: "first" })
			.mockResolvedValueOnce({ checked: true, tag: "second" })

		expect((await cache.resolve("1.1.1.1", load)).tag).toBe("first")

		jest.advanceTimersByTime(59_000)
		expect((await cache.resolve("1.1.1.1", load)).tag).toBe("first")
		expect(load).toHaveBeenCalledTimes(1)

		jest.advanceTimersByTime(2_000)
		expect((await cache.resolve("1.1.1.1", load)).tag).toBe("second")
		expect(load).toHaveBeenCalledTimes(2)
	})

	it("keys entries per IP", async () => {
		const cache = cacheFor()
		const load = jest.fn(async () => ({ checked: true, tag: "x" }))

		await cache.resolve("1.1.1.1", load)
		await cache.resolve("2.2.2.2", load)

		expect(load).toHaveBeenCalledTimes(2)
	})

	it("does not cache an unusable result", async () => {
		const cache = cacheFor()
		const load = jest.fn(async () => ({ checked: false, tag: "failed" }))

		await cache.resolve("1.1.1.1", load)
		await cache.resolve("1.1.1.1", load)

		expect(load).toHaveBeenCalledTimes(2)
	})

	it("stops coalescing once a lookup settles", async () => {
		const cache = cacheFor()
		const load = jest.fn(async () => ({ checked: false, tag: "failed" }))

		await cache.resolve("1.1.1.1", load)
		await cache.resolve("1.1.1.1", load)

		// An in-flight entry that was never cleared would make the second call reuse
		// the first promise and under-count.
		expect(load).toHaveBeenCalledTimes(2)
	})
})
