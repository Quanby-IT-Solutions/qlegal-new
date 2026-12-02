import type { Request } from "express"

import { sessionCheckPlace, signingCapture } from "./signing-capture"

function request(headers: Record<string, string>, remoteAddress?: string): Request {
	return { headers, socket: { remoteAddress } } as unknown as Request
}

describe("signingCapture", () => {
	it("takes the last X-Forwarded-For hop, not a forged leftmost entry", () => {
		const req = request({ "x-forwarded-for": "203.0.113.99, 203.0.113.7" })
		expect(signingCapture(req, undefined)).toEqual({ clientIp: "203.0.113.7" })
	})

	it("omits clientIp when the request resolves to unknown", () => {
		const req = request({})
		expect(signingCapture(req, undefined)).toEqual({})
	})

	it("omits everything when there is no request at all", () => {
		expect(signingCapture(undefined, undefined)).toEqual({})
	})

	it("prefers the session check's address over edge headers", () => {
		const req = request({
			"x-forwarded-for": "203.0.113.7",
			"cf-ipcountry": "PH",
			"cf-ipcity": "Legazpi",
		})
		expect(signingCapture(req, "Rizal St, Legazpi City, Albay")).toEqual({
			clientIp: "203.0.113.7",
			location: "Rizal St, Legazpi City, Albay",
			locationSource: "session_location_verify",
		})
	})

	it("falls back to coarse edge city / region / country headers", () => {
		const req = request({
			"x-forwarded-for": "203.0.113.7",
			"cf-ipcountry": "PH",
			"cf-region": "Bicol",
			"cf-ipcity": "Legazpi",
		})
		expect(signingCapture(req, undefined)).toEqual({
			clientIp: "203.0.113.7",
			location: "Legazpi, Bicol, PH",
			locationSource: "edge_headers",
		})
	})

	it("skips Cloudflare's XX and T1 markers and omits an absent location", () => {
		const req = request({ "x-forwarded-for": "203.0.113.7", "cf-ipcountry": "XX" })
		expect(signingCapture(req, undefined)).toEqual({ clientIp: "203.0.113.7" })
	})

	it("writes only the three minimized keys, never headers or a user-agent", () => {
		const req = request({
			"x-forwarded-for": "203.0.113.7",
			"user-agent": "Mozilla/5.0",
			"cf-ipcountry": "PH",
		})
		const capture = signingCapture(req, "Somewhere St")
		expect(Object.keys(capture).sort()).toEqual(["clientIp", "location", "locationSource"])
		expect(JSON.stringify(capture)).not.toContain("Mozilla")
	})
})

describe("sessionCheckPlace", () => {
	it("copies the formatted address from an allowed check only", () => {
		expect(
			sessionCheckPlace({ allowed: true, details: { formattedAddress: " Legazpi City " } })
		).toBe("Legazpi City")
		expect(
			sessionCheckPlace({ allowed: false, details: { formattedAddress: "Refused Place" } })
		).toBeUndefined()
	})

	it("treats a missing or empty address as absent", () => {
		expect(sessionCheckPlace({ allowed: true, details: {} })).toBeUndefined()
		expect(
			sessionCheckPlace({ allowed: true, details: { formattedAddress: "  " } })
		).toBeUndefined()
		expect(sessionCheckPlace(null)).toBeUndefined()
		expect(sessionCheckPlace([])).toBeUndefined()
	})
})
