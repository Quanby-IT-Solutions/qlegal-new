import { ORPCError } from "@orpc/server"

import { SlidingWindowRateLimitService } from "./sliding-window-rate-limit.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

describe("SlidingWindowRateLimitService", () => {
	it("enforces the in-memory sliding window", async () => {
		const service = new SlidingWindowRateLimitService({
			getClient: () => null,
		} as never)

		const params = { limit: 2, windowMs: 60_000, message: "slow down" }
		await service.check("user-a", params)
		await service.check("user-a", params)
		await expect(service.check("user-a", params)).rejects.toBeInstanceOf(ORPCError)
	})

	it("uses Redis when available", async () => {
		const evalFn = jest
			.fn()
			.mockResolvedValueOnce(1)
			.mockResolvedValueOnce(1)
			.mockResolvedValueOnce(0)
		const service = new SlidingWindowRateLimitService({
			getClient: () => ({ eval: evalFn }),
		} as never)

		const params = { limit: 2, windowMs: 60_000, message: "slow down" }
		await service.check("user-b", params)
		await service.check("user-b", params)
		await expect(service.check("user-b", params)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(evalFn).toHaveBeenCalledTimes(3)
	})

	it("THR-3: falls back to in-memory on Redis failure when failClosed is unset (convenience limit)", async () => {
		const evalFn = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"))
		const service = new SlidingWindowRateLimitService({
			getClient: () => ({ eval: evalFn }),
		} as never)

		const params = { limit: 1, windowMs: 60_000, message: "slow down" }
		// Redis errors both times; without failClosed it falls through to the memory limiter.
		await service.check("user-c", params)
		await expect(service.check("user-c", params)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
	})

	it("THR-3 exploit: denies (does not fall back) when failClosed is true and Redis errors", async () => {
		const evalFn = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"))
		const service = new SlidingWindowRateLimitService({
			getClient: () => ({ eval: evalFn }),
		} as never)

		const params = { limit: 1000, windowMs: 60_000, message: "slow down", failClosed: true }
		// A high limit proves this isn't the memory limiter kicking in — Redis being down
		// must deny outright, not silently allow via an unlimited-looking memory fallback.
		await expect(service.check("user-d", params)).rejects.toMatchObject({
			code: "SERVICE_UNAVAILABLE",
		})
		await expect(service.check("user-d", params)).rejects.toMatchObject({
			code: "SERVICE_UNAVAILABLE",
		})
	})

	describe("in-memory fallback idle-key eviction", () => {
		beforeEach(() => jest.useFakeTimers({ now: new Date("2026-11-14T00:00:00.000Z") }))
		afterEach(() => jest.useRealTimers())

		function memorySize(service: SlidingWindowRateLimitService): number {
			return (service as unknown as { hits: Map<string, unknown> }).hits.size
		}

		it("removes keys that are idle past their window, so the map does not grow forever", async () => {
			const service = new SlidingWindowRateLimitService({ getClient: () => null } as never)
			const params = { limit: 5, windowMs: 60_000, message: "slow down" }
			for (let user = 0; user < 100; user++) await service.check(`user-${user}`, params)
			expect(memorySize(service)).toBe(100)

			jest.advanceTimersByTime(61_000)
			await service.check("fresh-user", params)

			expect(memorySize(service)).toBe(1)
		})

		it("keeps keys that are still inside their own window, even with a longer-window key in the map", async () => {
			const service = new SlidingWindowRateLimitService({ getClient: () => null } as never)
			await service.check("short", { limit: 1, windowMs: 10_000, message: "slow down" })
			await service.check("long", { limit: 1, windowMs: 10 * 60_000, message: "slow down" })

			jest.advanceTimersByTime(61_000)
			await service.check("other", { limit: 1, windowMs: 10_000, message: "slow down" })

			expect(memorySize(service)).toBe(2) // "long" and "other"; "short" was swept
			await expect(
				service.check("long", { limit: 1, windowMs: 10 * 60_000, message: "slow down" })
			).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		})

		it("never loosens a limit: a limited key stays limited across a sweep", async () => {
			const service = new SlidingWindowRateLimitService({ getClient: () => null } as never)
			const params = { limit: 2, windowMs: 120_000, message: "slow down" }
			await service.check("user", params)
			await service.check("user", params)

			jest.advanceTimersByTime(61_000) // a sweep is due, the key is still inside its window
			await expect(service.check("user", params)).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})

			jest.advanceTimersByTime(60_000) // past the window: allowed again
			await expect(service.check("user", params)).resolves.toBeUndefined()
		})

		it("sweeps at most once per interval", async () => {
			const service = new SlidingWindowRateLimitService({ getClient: () => null } as never)
			const params = { limit: 5, windowMs: 1_000, message: "slow down" }
			await service.check("a", params) // first call sweeps an empty map
			jest.advanceTimersByTime(5_000)
			await service.check("b", params) // < 60s since the last sweep: "a" is idle but kept
			expect(memorySize(service)).toBe(2)
			jest.advanceTimersByTime(60_000)
			await service.check("c", params)
			expect(memorySize(service)).toBe(1)
		})
	})
})
