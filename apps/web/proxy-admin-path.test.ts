import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server"
import { NextResponse, type NextRequest } from "next/server"
import { describe, expect, it } from "vitest"

import { config } from "./proxy"
import { ADMIN_PATHNAME_HEADER, forwardAdminPathname } from "./proxy-admin-path"

function request(pathname: string, headers?: Record<string, string>) {
	return {
		nextUrl: new URL(`https://app.example.test${pathname}`),
		headers: new Headers(headers),
	} as NextRequest
}

const forwarded = (response: NextResponse) =>
	response.headers.get(`x-middleware-request-${ADMIN_PATHNAME_HEADER}`)

describe("forwardAdminPathname (T-008 review M4)", () => {
	it("forwards the real /admin pathname to the layout", () => {
		const response = forwardAdminPathname(request("/admin/payments"), NextResponse.next())
		expect(forwarded(response)).toBe("/admin/payments")
	})

	it("overwrites a value the browser sent", () => {
		const response = forwardAdminPathname(
			request("/admin/payments", { [ADMIN_PATHNAME_HEADER]: "/admin/messages" }),
			NextResponse.next()
		)
		expect(forwarded(response)).toBe("/admin/payments")
	})

	it("strips a spoofed value on other paths", () => {
		const response = forwardAdminPathname(
			request("/dashboard", { [ADMIN_PATHNAME_HEADER]: "/admin/messages" }),
			NextResponse.next()
		)
		expect(forwarded(response)).toBeNull()
		expect(response.headers.get("x-middleware-override-headers") ?? "").not.toContain(
			ADMIN_PATHNAME_HEADER
		)
	})

	it("leaves redirects (maintenance, MFA) untouched", () => {
		const redirect = NextResponse.redirect("https://app.example.test/mfa")
		expect(forwardAdminPathname(request("/admin/payments"), redirect)).toBe(redirect)
	})

	it("leaves non-admin pass-through responses untouched", () => {
		const next = NextResponse.next()
		expect(forwardAdminPathname(request("/dashboard"), next)).toBe(next)
	})
})

describe("proxy matcher covers every /admin path (T-008 review LOW 2)", () => {
	it.each([
		"/admin",
		"/admin/payments",
		"/admin/professionals/u1.js",
		"/admin/professionals/u1.css",
		"/admin/messages/x.txt",
		"/admin/users/a.png",
	])("runs the proxy for %s, so a client-sent header is replaced or stripped", url => {
		expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
	})

	it("still skips static files outside /admin", () => {
		expect(unstable_doesMiddlewareMatch({ config, url: "/logo.png" })).toBe(false)
		expect(unstable_doesMiddlewareMatch({ config, url: "/_next/static/chunk.js" })).toBe(false)
	})

	it("strips a spoofed header on a static-looking /admin path", () => {
		const response = forwardAdminPathname(
			request("/admin/professionals/u1.js", { [ADMIN_PATHNAME_HEADER]: "/admin/messages" }),
			NextResponse.next()
		)
		expect(forwarded(response)).toBe("/admin/professionals/u1.js")
	})
})
