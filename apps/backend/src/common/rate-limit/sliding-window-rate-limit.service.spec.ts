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
})
