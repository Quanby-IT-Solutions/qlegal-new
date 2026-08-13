import { ORPCError } from "@orpc/server"

import { ChatbotRateLimitService } from "./rate-limit.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		CHATBOT_RATE_LIMIT_DAILY_MAX: 2,
		CHATBOT_RATE_LIMIT_DAILY_WINDOW_MS: 86_400_000,
		CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_MAX: 2,
		CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_WINDOW_MS: 60_000,
	},
}))

describe("ChatbotRateLimitService", () => {
	it("enforces the in-memory daily limit when Redis is unavailable", async () => {
		const service = new ChatbotRateLimitService({ getClient: () => null } as never)

		await service.check("1.1.1.1")
		await service.check("1.1.1.1")
		await expect(service.check("1.1.1.1")).rejects.toBeInstanceOf(ORPCError)
	})

	it("gap-4: daily tier denies (does not fall back to memory) when Redis errors", async () => {
		const evalFn = jest.fn().mockRejectedValue(new Error("ECONNREFUSED"))
		const service = new ChatbotRateLimitService({
			getClient: () => ({ eval: evalFn }),
		} as never)

		await expect(service.check("2.2.2.2")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" })
		// A second call proves it's a real deny, not the memory limiter having quietly
		// taken over with room left (CHATBOT_RATE_LIMIT_DAILY_MAX is 2 in this mock).
		await expect(service.check("2.2.2.2")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" })
	})

	it("session (per-minute) tier still falls back to memory when only its Redis command fails", async () => {
		// Daily runs first each check() and is fail-closed, so isolating the session
		// tier's fail-open behavior means letting daily's own eval succeed via Redis
		// while only the session-keyed eval call fails.
		const evalFn = jest.fn(async (_script: string, _numKeys: number, redisKey: string) => {
			if (redisKey.includes("daily")) return 1
			throw new Error("ECONNREFUSED")
		})
		const service = new ChatbotRateLimitService({
			getClient: () => ({ eval: evalFn }),
		} as never)

		await service.check("3.3.3.1", "session-a")
		await service.check("3.3.3.2", "session-a")
		await expect(service.check("3.3.3.3", "session-a")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
	})
})
