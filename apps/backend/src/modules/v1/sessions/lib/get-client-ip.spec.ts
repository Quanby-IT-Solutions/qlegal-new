import type { Request } from "express"

import { resolveEffectiveClientIp } from "./get-client-ip"

function mockReq(overrides: Partial<Request> = {}): Request {
	return {
		headers: {},
		socket: { remoteAddress: "127.0.0.1" },
		ip: "127.0.0.1",
		...overrides,
	} as Request
}

describe("resolveEffectiveClientIp", () => {
	it("uses browser egress IP when server only sees localhost", () => {
		const result = resolveEffectiveClientIp(mockReq(), "203.0.114.50")
		expect(result.ip).toBe("203.0.114.50")
		expect(result.browserIp).toBe("203.0.114.50")
		expect(result.ipPathMismatch).toBe(false)
	})

	it("flags mismatch when header and browser public IPs differ", () => {
		const result = resolveEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "8.8.8.8" } }),
			"203.0.114.50"
		)
		expect(result.ipPathMismatch).toBe(true)
		expect(result.ip).toBe("8.8.8.8")
		expect(result.browserIp).toBe("203.0.114.50")
	})

	it("prefers header public IP when it matches browser egress", () => {
		const result = resolveEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "203.0.114.50" } }),
			"203.0.114.50"
		)
		expect(result.ipPathMismatch).toBe(false)
		expect(result.ip).toBe("203.0.114.50")
	})

	it("ignores a forged leftmost X-Forwarded-For entry", () => {
		const result = resolveEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "1.2.3.4, 203.0.114.50" } }),
			"203.0.114.50"
		)
		expect(result.ip).toBe("203.0.114.50")
		expect(result.ipPathMismatch).toBe(false)
	})

	it("ignores client-supplied cf-connecting-ip", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: {
					"cf-connecting-ip": "1.2.3.4",
					"x-real-ip": "203.0.114.50",
					"x-forwarded-for": "1.2.3.4, 203.0.114.50",
				},
			}),
			"203.0.114.50"
		)
		expect(result.ip).toBe("203.0.114.50")
	})

	it("does not let a spoofed X-Real-IP override the appended X-Forwarded-For hop", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: {
					"x-real-ip": "1.2.3.4",
					"x-forwarded-for": "1.2.3.4, 203.0.114.50",
				},
			})
		)
		expect(result.ip).toBe("203.0.114.50")
	})

	it("uses nginx X-Real-IP when it matches the rightmost forwarded hop", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: {
					"x-real-ip": "203.0.114.50",
					"x-forwarded-for": "203.0.114.50",
				},
			})
		)
		expect(result.ip).toBe("203.0.114.50")
	})

	it("ignores forwarded headers when the socket peer is not a trusted proxy", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: { "x-forwarded-for": "1.2.3.4", "cf-connecting-ip": "1.2.3.4" },
				socket: { remoteAddress: "198.51.100.10" } as Request["socket"],
			})
		)
		expect(result.ip).toBe("198.51.100.10")
	})

	it("walks left past a private proxy hop to the client the outer proxy appended", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: { "x-forwarded-for": "1.2.3.4, 203.0.114.50, 10.0.0.8" },
				socket: { remoteAddress: "172.18.0.2" } as Request["socket"],
			})
		)
		expect(result.ip).toBe("203.0.114.50")
	})

	it("honours a trusted hop count greater than one", () => {
		const result = resolveEffectiveClientIp(
			mockReq({
				headers: { "x-forwarded-for": "1.2.3.4, 203.0.114.8, 198.51.100.20" },
			}),
			null,
			{ hops: 2, cidrs: ["127.0.0.0/8"] }
		)
		expect(result.ip).toBe("203.0.114.8")
	})
})
