import type { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { env } from "@/env"

import { resetMfaStatusCacheForTests, runAppProxyGates } from "./proxy-app-gates"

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

function createRequest(pathname: string, cookie?: string, headers?: Record<string, string>) {
	const url = new URL(`https://app.example.test${pathname}`)
	const nextUrl = Object.assign(url, {
		clone: () => new URL(url.href),
	})
	const headerMap = new Headers(headers)
	if (cookie) headerMap.set("cookie", cookie)
	const cookies = {
		getAll: () =>
			cookie
				? cookie.split(";").map(value => {
						const [name = "", ...rest] = value.trim().split("=")
						return { name, value: rest.join("=") }
					})
				: [],
	}

	return { nextUrl, headers: headerMap, cookies } as NextRequest
}

function mockMfaStatus(status: number, body: { enabled: boolean; mfaVerified: boolean }) {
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
		resetMfaStatusCacheForTests()
		vi.unstubAllGlobals()
	})

	it("denies AUTH-03-style public-path prefix bypasses when MFA is pending", async () => {
		mockMfaStatus(200, { enabled: true, mfaVerified: false })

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

	it("lets the CRL distribution point through without an MFA check, even with a session cookie", async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal("fetch", fetchSpy)

		const response = await runAppProxyGates(
			createRequest("/crl/quanby-signing-ca.crl", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
		expect(response.headers.get("x-middleware-rewrite")).toBeNull()
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it("keeps the CRL distribution point reachable while maintenance mode is on", async () => {
		const mutableEnv = env as { MAINTENANCE_MODE?: string }
		mutableEnv.MAINTENANCE_MODE = "true"
		try {
			const crl = await runAppProxyGates(createRequest("/crl/quanby-signing-ca.crl"))
			expect(crl.headers.get("x-middleware-rewrite")).toBeNull()

			const page = await runAppProxyGates(createRequest("/dashboard"))
			expect(page.headers.get("x-middleware-rewrite")).toContain("/maintenance")
		} finally {
			mutableEnv.MAINTENANCE_MODE = "false"
		}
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

	it("continues into the app when MFA status fetch fails", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("backend unavailable")))

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
	})

	it("continues when MFA is disabled", async () => {
		mockMfaStatus(200, { enabled: false, mfaVerified: true })

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
	})

	it("continues when MFA is enabled and already verified", async () => {
		mockMfaStatus(200, { enabled: true, mfaVerified: true })

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
	})

	it("redirects to MFA only when enabled and unverified", async () => {
		mockMfaStatus(200, { enabled: true, mfaVerified: false })

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(307)
		expect(response.headers.get("location")).toBe("https://app.example.test/mfa")
	})

	it("reuses a cached verified MFA status on later navigations", async () => {
		mockMfaStatus(200, { enabled: true, mfaVerified: true })
		const cookie = "better-auth.session_token=abc"

		await runAppProxyGates(createRequest("/dashboard", cookie))
		const second = await runAppProxyGates(createRequest("/notarized", cookie))

		expect(second.status).toBe(200)
		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it("re-checks MFA status for an unverified session once the short TTL passes", async () => {
		vi.useFakeTimers()
		try {
			mockMfaStatus(200, { enabled: true, mfaVerified: false })
			const cookie = "better-auth.session_token=abc"

			await runAppProxyGates(createRequest("/dashboard", cookie))
			vi.advanceTimersByTime(16_000)
			mockMfaStatus(200, { enabled: true, mfaVerified: true })
			const response = await runAppProxyGates(createRequest("/dashboard", cookie))

			expect(response.status).toBe(200)
			expect(fetch).toHaveBeenCalledTimes(1)
		} finally {
			vi.useRealTimers()
		}
	})

	it("does not share cached MFA status across session cookies", async () => {
		mockMfaStatus(200, { enabled: true, mfaVerified: true })
		await runAppProxyGates(createRequest("/dashboard", "better-auth.session_token=abc"))

		mockMfaStatus(200, { enabled: true, mfaVerified: false })
		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=other")
		)

		expect(response.status).toBe(307)
	})

	it("continues on non-OK MFA status HTTP", async () => {
		mockMfaStatus(503, { enabled: true, mfaVerified: false })

		const response = await runAppProxyGates(
			createRequest("/dashboard", "better-auth.session_token=abc")
		)

		expect(response.status).toBe(200)
	})
})
