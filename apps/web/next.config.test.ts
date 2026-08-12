import { describe, expect, it } from "vitest"

import config from "./next.config"

describe("next security headers", () => {
	it("applies report-only CSP and baseline browser hardening headers to every web response", async () => {
		expect(config.headers).toBeTypeOf("function")

		const headers = await config.headers!()
		const globalHeaders = headers.find(entry => entry.source === "/:path*")?.headers ?? []
		const headerMap = new Map(globalHeaders.map(header => [header.key.toLowerCase(), header.value]))
		const csp = headerMap.get("content-security-policy-report-only")

		expect(csp).toContain("default-src 'self'")
		expect(csp).toContain("connect-src 'self' https: wss: ws:")
		expect(csp).toContain("frame-src 'self' https:")
		expect(headerMap.get("strict-transport-security")).toBe(
			"max-age=63072000; includeSubDomains; preload"
		)
		expect(headerMap.get("x-frame-options")).toBe("DENY")
		expect(headerMap.get("x-content-type-options")).toBe("nosniff")
		expect(headerMap.get("referrer-policy")).toBe("strict-origin-when-cross-origin")
		expect(headerMap.get("permissions-policy")).toContain("camera=(self)")
	})
})
