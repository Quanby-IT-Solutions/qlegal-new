import type { Request } from "express"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { PublicProfileController } from "./public-profile.controller"

/**
 * The REAL sliding-window limiter (its in-process fallback, as no Redis client is configured) wired
 * into the real controller; only the profile service is a stub, so the test can prove a limited call
 * never reaches it.
 */

jest.mock("@/config/env.config", () => ({
	env: { PUBLIC_PROFILE_RATE_LIMIT_PER_IP: 3, NODE_ENV: "test" },
}))
jest.mock("@/config/api-versions.config", () => ({
	v1: { publicProfile: { get: {} } },
}))
jest.mock("@orpc/nest", () => ({ Implement: () => () => undefined }))
jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string; data?: unknown }
		) {
			super(options?.message ?? code)
		}
	},
}))
jest.mock("@thallesp/nestjs-better-auth", () => ({ AllowAnonymous: () => () => undefined }))
jest.mock("./public-profile.service", () => ({ PublicProfileService: class {} }))

type Handler = (args: { input: { id: string } }) => Promise<unknown>

const LIMIT = 3

function request(ip: string, forwardedFor?: string): Request {
	return {
		headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
		socket: { remoteAddress: ip },
	} as unknown as Request
}

function setup() {
	const limiter = new SlidingWindowRateLimitService({ getClient: () => null } as never)
	const service = { get: jest.fn(async (id: string) => ({ id })) }
	const controller = new PublicProfileController(service as never, limiter)
	const call = async (req: Request, id = "usr_a") => {
		const handler = (await controller.get(req)) as unknown as Handler
		return handler({ input: { id } })
	}
	return { call, service }
}

describe("publicProfile.get rate limit", () => {
	beforeEach(() => {
		jest.useFakeTimers({ now: new Date("2026-11-16T00:00:00.000Z") })
	})
	afterEach(() => {
		jest.useRealTimers()
	})

	it("rejects the request after the limit from one address and never reaches the service", async () => {
		const { call, service } = setup()
		for (let i = 0; i < LIMIT; i += 1) await call(request("10.0.0.1"))
		expect(service.get).toHaveBeenCalledTimes(LIMIT)

		await expect(call(request("10.0.0.1"))).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		expect(service.get).toHaveBeenCalledTimes(LIMIT)
	})

	it("does not limit a different address", async () => {
		const { call } = setup()
		for (let i = 0; i < LIMIT; i += 1) await call(request("10.0.0.1"))
		await expect(call(request("10.0.0.1"))).rejects.toBeDefined()

		await expect(call(request("10.0.0.2"))).resolves.toEqual({ id: "usr_a" })
	})

	it("counts malformed and unknown ids too, because the limit runs before the lookup", async () => {
		const { call, service } = setup()
		service.get.mockRejectedValue(new Error("not found"))
		for (let i = 0; i < LIMIT; i += 1)
			await expect(call(request("10.0.0.3"), "bad/id")).rejects.toThrow("not found")
		await expect(call(request("10.0.0.3"))).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
	})

	it("keys on the trusted forwarded address (the visitor the web server forwards), not the web server", async () => {
		const { call } = setup()
		for (let i = 0; i < LIMIT; i += 1) await call(request("172.18.0.5", "198.51.100.7"))
		await expect(call(request("172.18.0.5", "198.51.100.7"))).rejects.toBeDefined()
		await expect(call(request("172.18.0.5", "198.51.100.8"))).resolves.toBeDefined()
	})

	it("frees the address again after the window", async () => {
		const { call } = setup()
		for (let i = 0; i < LIMIT; i += 1) await call(request("10.0.0.4"))
		await expect(call(request("10.0.0.4"))).rejects.toBeDefined()
		jest.setSystemTime(new Date("2026-11-16T00:01:01.000Z"))
		await expect(call(request("10.0.0.4"))).resolves.toBeDefined()
	})
})
