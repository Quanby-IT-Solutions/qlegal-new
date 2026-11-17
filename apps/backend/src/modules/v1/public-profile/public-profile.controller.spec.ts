import type { Request } from "express"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"

import { PublicProfileController } from "./public-profile.controller"

/**
 * The REAL sliding-window limiter (its in-process fallback, as no Redis client is configured) wired
 * into the real controller; only the profile service is a stub, so the test can prove a limited call
 * never reaches it.
 */

jest.mock("@/config/env.config", () => ({
	env: {
		PUBLIC_PROFILE_RATE_LIMIT_PER_IP: 3,
		PUBLIC_PROFILE_ONLINE_RATE_LIMIT_PER_IP: 5,
		NODE_ENV: "test",
	},
}))
// getLocationClientIp is the real one (T-002); the trusted proxy settings are the defaults:
// one hop, loopback + RFC1918.
jest.mock("@/config/api-versions.config", () => ({
	v1: { publicProfile: { get: {}, online: {} } },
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
		res: { setHeader: jest.fn() },
	} as unknown as Request
}

const setHeaderOf = (req: Request) => (req.res as unknown as { setHeader: jest.Mock }).setHeader

function setup() {
	const limiter = new SlidingWindowRateLimitService({ getClient: () => null } as never)
	const service = {
		get: jest.fn(async (id: string) => ({ id })),
		online: jest.fn(async () => ({ isOnline: true })),
	}
	const controller = new PublicProfileController(service as never, limiter)
	const call = async (req: Request, id = "usr_a") => {
		const handler = (await controller.get(req)) as unknown as Handler
		return handler({ input: { id } })
	}
	const callOnline = async (req: Request, id = "usr_a") => {
		const handler = (await controller.online(req)) as unknown as Handler
		return handler({ input: { id } })
	}
	return { call, callOnline, service }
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

	describe("two hops: client, then a trusted proxy, then Next, then Nest", () => {
		// Nest's TCP peer is the Next server (private address). The proxy in front of Next (host
		// nginx or the ALB) appended the client, and Next forwards the whole chain; an nginx
		// between Next and Nest would append Next's own private address as the last hop.
		const NEXT = "172.18.0.5"
		const PROXY = "10.0.0.9"

		it("gives two different clients behind the same proxy separate buckets", async () => {
			const { call } = setup()
			for (let i = 0; i < LIMIT; i += 1) await call(request(NEXT, `198.51.100.7, ${PROXY}`))
			await expect(call(request(NEXT, `198.51.100.7, ${PROXY}`))).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
			// Client B shares the proxy and the web server with A and is untouched.
			for (let i = 0; i < LIMIT; i += 1) {
				await expect(call(request(NEXT, `203.0.113.20, ${PROXY}`))).resolves.toBeDefined()
			}
			await expect(call(request(NEXT, `203.0.113.20, ${PROXY}`))).rejects.toBeDefined()
		})

		it("walks left past every trusted hop to the client", async () => {
			const { call } = setup()
			const chain = `198.51.100.7, ${PROXY}, 10.0.0.10, ${NEXT}`
			for (let i = 0; i < LIMIT; i += 1) await call(request(NEXT, chain))
			await expect(call(request(NEXT, chain))).rejects.toBeDefined()
			await expect(
				call(request(NEXT, `203.0.113.20, ${PROXY}, 10.0.0.10, ${NEXT}`))
			).resolves.toBeDefined()
		})

		it("is not escaped by a spoofed left-most entry: the client still lands in the same bucket", async () => {
			const { call } = setup()
			for (let i = 0; i < LIMIT; i += 1) {
				await call(request(NEXT, `1.2.3.${i}, 198.51.100.7, ${PROXY}`))
			}
			await expect(call(request(NEXT, `9.9.9.9, 198.51.100.7, ${PROXY}`))).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
		})

		it("ignores cf-connecting-ip and x-real-ip supplied by the client", async () => {
			const { call } = setup()
			const withHeaders = (cf: string) =>
				({
					headers: {
						"x-forwarded-for": `198.51.100.7, ${PROXY}`,
						"cf-connecting-ip": cf,
						"x-real-ip": cf,
					},
					socket: { remoteAddress: NEXT },
				}) as unknown as Request
			for (let i = 0; i < LIMIT; i += 1) await call(withHeaders(`5.5.5.${i}`))
			await expect(call(withHeaders("6.6.6.6"))).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
		})

		it("does not let a public peer choose its own address with headers", async () => {
			const { call } = setup()
			// Not the web server: a direct caller on a public address claiming to be someone else.
			for (let i = 0; i < LIMIT; i += 1) await call(request("192.0.2.50", `7.7.7.${i}`))
			await expect(call(request("192.0.2.50", "8.8.8.8"))).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
		})
	})

	it("frees the address again after the window", async () => {
		const { call } = setup()
		for (let i = 0; i < LIMIT; i += 1) await call(request("10.0.0.4"))
		await expect(call(request("10.0.0.4"))).rejects.toBeDefined()
		jest.setSystemTime(new Date("2026-11-16T00:01:01.000Z"))
		await expect(call(request("10.0.0.4"))).resolves.toBeDefined()
	})
})

describe("publicProfile.online rate limit", () => {
	const ONLINE_LIMIT = 5

	beforeEach(() => {
		jest.useFakeTimers({ now: new Date("2026-11-16T00:00:00.000Z") })
	})
	afterEach(() => {
		jest.useRealTimers()
	})

	it("has its own, higher limit, then rejects without reaching the service", async () => {
		const { callOnline, service } = setup()
		expect(ONLINE_LIMIT).toBeGreaterThan(LIMIT)
		for (let i = 0; i < ONLINE_LIMIT; i += 1) {
			await expect(callOnline(request("10.0.0.1"))).resolves.toEqual({ isOnline: true })
		}
		await expect(callOnline(request("10.0.0.1"))).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		expect(service.online).toHaveBeenCalledTimes(ONLINE_LIMIT)
	})

	it("is a separate bucket: polling does not use up the page's budget, nor the reverse", async () => {
		const { call, callOnline } = setup()
		for (let i = 0; i < ONLINE_LIMIT; i += 1) await callOnline(request("10.0.0.1"))
		await expect(callOnline(request("10.0.0.1"))).rejects.toBeDefined()
		await expect(call(request("10.0.0.1"))).resolves.toEqual({ id: "usr_a" })

		for (let i = 0; i < LIMIT - 1; i += 1) await call(request("10.0.0.1"))
		await expect(call(request("10.0.0.1"))).rejects.toBeDefined()
		await expect(callOnline(request("10.0.0.2"))).resolves.toEqual({ isOnline: true })
	})

	it("keys on the trusted-proxy client address, so visitors behind one proxy do not share a bucket", async () => {
		const { callOnline } = setup()
		for (let i = 0; i < ONLINE_LIMIT; i += 1) {
			await callOnline(request("10.0.0.9", "203.0.113.5"))
		}
		await expect(callOnline(request("10.0.0.9", "203.0.113.5"))).rejects.toBeDefined()
		await expect(callOnline(request("10.0.0.9", "203.0.113.6"))).resolves.toEqual({
			isOnline: true,
		})
	})
})

describe("publicProfile.online misses and caching", () => {
	beforeEach(() => {
		jest.useFakeTimers({ now: new Date("2026-11-16T00:00:00.000Z") })
	})
	afterEach(() => {
		jest.useRealTimers()
	})

	const notFound = async () => {
		const { ORPCError } = jest.requireMock("@orpc/server") as {
			ORPCError: new (code: string, options?: { message?: string }) => Error
		}
		throw new ORPCError("NOT_FOUND", { message: "This page isn't available." })
	}

	it("charges a NOT_FOUND to the page bucket, so /online is no cheaper an id oracle than get", async () => {
		const { call, callOnline, service } = setup()
		service.online.mockImplementation(notFound)
		for (let i = 0; i < LIMIT; i += 1) {
			await expect(callOnline(request("10.0.0.1"), `usr_probe_${i}`)).rejects.toMatchObject({
				code: "NOT_FOUND",
			})
		}
		// The page budget is spent: the next probe through either route is a 429, not a 404.
		await expect(callOnline(request("10.0.0.1"), "usr_probe_x")).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		})
		await expect(call(request("10.0.0.1"))).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		// Another address is unaffected.
		await expect(call(request("10.0.0.2"))).resolves.toEqual({ id: "usr_a" })
	})

	it("does not charge the page bucket for a found profile", async () => {
		const { call, callOnline } = setup()
		for (let i = 0; i < LIMIT + 1; i += 1) await callOnline(request("10.0.0.1"))
		await expect(call(request("10.0.0.1"))).resolves.toEqual({ id: "usr_a" })
	})

	it("sends Cache-Control: no-store on a hit, a miss and a 429", async () => {
		const { callOnline, service } = setup()
		const hit = request("10.0.0.3")
		await callOnline(hit)
		expect(setHeaderOf(hit)).toHaveBeenCalledWith("Cache-Control", "no-store")

		service.online.mockImplementation(notFound)
		const miss = request("10.0.0.4")
		await expect(callOnline(miss)).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(setHeaderOf(miss)).toHaveBeenCalledWith("Cache-Control", "no-store")

		for (let i = 0; i < 5; i += 1) await callOnline(request("10.0.0.5")).catch(() => undefined)
		const limited = request("10.0.0.5")
		await expect(callOnline(limited)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" })
		expect(setHeaderOf(limited)).toHaveBeenCalledWith("Cache-Control", "no-store")
	})

	it("get does not send no-store (its profile is cacheable)", async () => {
		const { call } = setup()
		const req = request("10.0.0.6")
		await call(req)
		expect(setHeaderOf(req)).not.toHaveBeenCalled()
	})
})
