import { NextRequest, NextResponse } from "next/server"
import { describe, expect, it } from "vitest"

import { stripNativeClientHeadersFromApi } from "./proxy-api-headers"

function request(pathname: string, headers: Record<string, string> = {}) {
	return new NextRequest(`http://localhost:3001${pathname}`, { headers })
}

/** Next encodes request-header overrides as `x-middleware-request-*` on the response. */
function forwardedHeader(response: NextResponse, name: string): string | null {
	return response.headers.get(`x-middleware-request-${name}`)
}

function overrides(response: NextResponse): string | null {
	return response.headers.get("x-middleware-override-headers")
}

describe("stripNativeClientHeadersFromApi", () => {
	it("removes X-Qlegal-Client from a proxied /api/v1/auth request", () => {
		const req = request("/api/v1/auth/get-session", {
			"x-qlegal-client": "mobile",
			"cookie": "better-auth.session_token=abc",
		})
		const out = stripNativeClientHeadersFromApi(req, NextResponse.next())
		expect(out.headers.get("x-middleware-next")).toBe("1")
		expect(overrides(out)?.split(",")).not.toContain("x-qlegal-client")
		expect(forwardedHeader(out, "x-qlegal-client")).toBeNull()
		// everything else is forwarded unchanged
		expect(forwardedHeader(out, "cookie")).toBe("better-auth.session_token=abc")
	})

	it("leaves non-API pages and API requests without the header untouched", () => {
		const page = NextResponse.next()
		expect(
			stripNativeClientHeadersFromApi(request("/dashboard", { "x-qlegal-client": "mobile" }), page)
		).toBe(page)
		const plain = NextResponse.next()
		expect(stripNativeClientHeadersFromApi(request("/api/v1/auth/get-session"), plain)).toBe(plain)
	})

	it("does not touch a redirect or rewrite returned by an earlier gate", () => {
		const redirect = NextResponse.redirect("http://localhost:3001/login")
		expect(
			stripNativeClientHeadersFromApi(
				request("/api/v1/auth/get-session", { "x-qlegal-client": "mobile" }),
				redirect
			)
		).toBe(redirect)
	})

	it("keeps response headers and cookies set by earlier gates", () => {
		const earlier = NextResponse.next()
		earlier.headers.set("x-test", "1")
		earlier.headers.append("set-cookie", "a=1; Path=/")
		const out = stripNativeClientHeadersFromApi(
			request("/api/v1/auth/sign-in/email", { "x-qlegal-client": "mobile" }),
			earlier
		)
		expect(out.headers.get("x-test")).toBe("1")
		expect(out.headers.getSetCookie()).toEqual(["a=1; Path=/"])
	})
})
