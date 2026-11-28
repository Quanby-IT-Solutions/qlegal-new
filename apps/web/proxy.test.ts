import { NextRequest, NextResponse } from "next/server"
import { describe, expect, it, vi } from "vitest"

import { proxy } from "./proxy"

vi.mock("./proxy-app-gates", () => ({
	runAppProxyGates: vi.fn(async () => NextResponse.next()),
}))

/** Chrome 49: far below the supported floor, so a browser page would be shown. */
const OLD_CHROME =
	"Mozilla/5.0 (Windows NT 6.1; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/49.0.2623.112 Safari/537.36"

function request(pathname: string) {
	return new NextRequest(`https://app.example.test${pathname}`, {
		headers: { "user-agent": OLD_CHROME },
	})
}

describe("proxy unsupported-browser short-circuit", () => {
	it("still shows the unsupported-browser page for an old browser on an app page", async () => {
		const response = await proxy(request("/dashboard"))

		expect(response.headers.get("content-type")).toContain("text/html")
		expect(response.headers.get("cache-control")).toBe("no-store")
	})

	it("never answers the CRL distribution point with that page, whatever the user agent", async () => {
		const response = await proxy(request("/crl/quanby-signing-ca.crl"))

		expect(response.headers.get("content-type")).toBeNull()
		expect(response.headers.get("x-middleware-next")).toBe("1")
	})
})

describe("proxy strips the native-client header from /api requests", () => {
	it("forwards /api/v1/auth/get-session without X-Qlegal-Client", async () => {
		const req = new NextRequest("https://app.example.test/api/v1/auth/get-session", {
			headers: { "x-qlegal-client": "mobile", "user-agent": "Mozilla/5.0 Chrome/130" },
		})
		const response = await proxy(req)
		expect(response.headers.get("x-middleware-next")).toBe("1")
		expect(response.headers.get("x-middleware-override-headers")?.split(",")).not.toContain(
			"x-qlegal-client"
		)
	})
})
