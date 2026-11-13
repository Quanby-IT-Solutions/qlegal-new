import type { Request } from "express"

import { resolveEffectiveClientIp, resolveHardenedEffectiveClientIp } from "./get-client-ip"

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
})

describe("resolveHardenedEffectiveClientIp", () => {
	it("uses the right-most X-Forwarded-For hop (the one the trusted edge appended)", () => {
		const result = resolveHardenedEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "1.1.1.1, 175.176.30.40" } })
		)
		expect(result.ip).toBe("175.176.30.40")
		expect(result.headerIp).toBe("175.176.30.40")
	})

	it("ignores client-spoofable cf-connecting-ip, x-real-ip and left-most X-Forwarded-For hops", () => {
		const result = resolveHardenedEffectiveClientIp(
			mockReq({
				headers: {
					"cf-connecting-ip": "8.8.8.8",
					"x-real-ip": "8.8.4.4",
					"x-forwarded-for": "9.9.9.9, 1.1.1.1, 175.176.30.40",
				},
				socket: { remoteAddress: "10.0.0.1" },
			} as never)
		)
		expect(result.ip).toBe("175.176.30.40")
	})

	it("contrasts with the lobby helper, which trusts the spoofable headers", () => {
		const req = mockReq({
			headers: { "cf-connecting-ip": "8.8.8.8", "x-forwarded-for": "9.9.9.9, 175.176.30.40" },
		})
		expect(resolveEffectiveClientIp(req).ip).toBe("8.8.8.8")
		expect(resolveHardenedEffectiveClientIp(req).ip).toBe("175.176.30.40")
	})

	it("falls back to the socket address when there is no forwarded header", () => {
		const result = resolveHardenedEffectiveClientIp(
			mockReq({ socket: { remoteAddress: "::ffff:175.176.30.40" } } as never)
		)
		expect(result.ip).toBe("175.176.30.40")
	})

	it("returns no header IP when nothing identifies the client, and uses the browser IP instead", () => {
		const req = mockReq({ socket: {} } as never)
		expect(resolveHardenedEffectiveClientIp(req)).toMatchObject({
			ip: null,
			headerIp: null,
			ipPathMismatch: false,
		})
		const withBrowser = resolveHardenedEffectiveClientIp(req, " 175.176.30.40 ")
		expect(withBrowser.ip).toBe("175.176.30.40")
		expect(withBrowser.browserIp).toBe("175.176.30.40")
	})

	it("flags a mismatch when the trusted hop and the browser egress differ, keeping the hop as the IP", () => {
		const result = resolveHardenedEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "175.176.30.40" } }),
			"203.0.114.50"
		)
		expect(result.ipPathMismatch).toBe(true)
		expect(result.ip).toBe("175.176.30.40")
		expect(result.browserIp).toBe("203.0.114.50")
	})

	it("treats a private or non-IP trusted hop as non-public and prefers the browser egress", () => {
		const result = resolveHardenedEffectiveClientIp(
			mockReq({ headers: { "x-forwarded-for": "10.1.2.3" } }),
			"203.0.114.50"
		)
		expect(result.ip).toBe("203.0.114.50")
		expect(result.headerIp).toBe("10.1.2.3")
		expect(result.ipPathMismatch).toBe(false)
	})
})
