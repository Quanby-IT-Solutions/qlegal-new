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
})
