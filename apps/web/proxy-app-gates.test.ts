import type { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { runAppProxyGates } from "./proxy-app-gates"

vi.mock("@/env", () => ({
	env: {
		BACKEND_PROXY_ORIGIN: undefined,
		INTERNAL_API_BASE_URL: undefined,
		MAINTENANCE_MODE: "false",
		NEXT_PUBLIC_API_BASE_URL: "https://api.example.test/api",
		NEXT_PUBLIC_API_VERSION: "v1",
		NODE_ENV: "test",
	},
}))

function createRequest(pathname: string, cookie?: string) {
	const url = new URL(`https://app.example.test${pathname}`)
	const nextUrl = Object.assign(url, {
		clone: () => new URL(url.href),
	})
	const headers = new Headers(cookie ? { cookie } : undefined)
	const cookies = {
		getAll: () =>
			cookie
				? cookie.split(";").map(value => {
						const [name = "", ...rest] = value.trim().split("=")
						return { name, value: rest.join("=") }
					})
				: [],
	}

	return { nextUrl, headers, cookies } as NextRequest
}

function mockMfaStatus(status: number, body: { mfaVerified: boolean }) {
	vi.stubGlobal(
		"fetch",
		vi.fn().mockResolvedValue(
			new Response(JSON.stringify(body), {
				status,
				headers: { "content-type": "application/json" },
			})
		)
	)
}

describe("runAppProxyGates", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("denies AUTH-03-style public-path prefix bypasses when MFA is pending", async () => {
		mockMfaStatus(200, { mfaVerified: false })

		const response = await runAppProxyGates(
			createRequest("/loginx", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(307)
		expect(response.headers.get("location")).toBe("https://app.example.test/mfa")
	})

	it("allows slash-terminated public path descendants without checking MFA status", async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal("fetch", fetchSpy)

		const response = await runAppProxyGates(
			createRequest("/login/recover", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it("allows password reset pages without checking MFA status", async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal("fetch", fetchSpy)

		const forgot = await runAppProxyGates(
			createRequest("/forgot-password", "better-auth.session_token=abc")
		)
		const reset = await runAppProxyGates(
			createRequest("/reset-password?token=abc", "better-auth.session_token=abc")
		)

		expect(forgot.status).toBe(200)
		expect(reset.status).toBe(200)
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it("fails closed when MFA status cannot be evaluated for an authenticated request", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("backend unavailable")))

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(307)
		expect(response.headers.get("location")).toBe("https://app.example.test/mfa")
	})
})
