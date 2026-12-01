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

function mockMfaStatus(
	status: number,
	body: { enabled: boolean; mfaVerified: boolean; adminAllowList?: boolean }
) {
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
			expect(crl.status).toBe(200)

			const page = await runAppProxyGates(createRequest("/dashboard"))
			expect(page.status).toBe(307)
			expect(page.headers.get("location")).toBe("https://app.example.test/maintenance")
		} finally {
			mutableEnv.MAINTENANCE_MODE = "false"
		}
	})

	it("lets admin and legacy audit-trails paths through while maintenance mode is on", async () => {
		const mutableEnv = env as { MAINTENANCE_MODE?: string }
		mutableEnv.MAINTENANCE_MODE = "true"
		try {
			const admin = await runAppProxyGates(createRequest("/admin/notarized-documents"))
			expect(admin.status).toBe(200)
			expect(admin.headers.get("location")).toBeNull()

			const audit = await runAppProxyGates(createRequest("/admin/audit-trails"))
			expect(audit.status).toBe(200)

			const legacy = await runAppProxyGates(createRequest("/audit-trails"))
			expect(legacy.status).toBe(200)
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

	describe("Operations Admin allow-list (T-008 review M4)", () => {
		const cookie = "better-auth.session_token=abc"
		const opsStatus = { enabled: true, mfaVerified: true, adminAllowList: true }

		it("redirects a normal request outside the allow-list to the QChat inbox", async () => {
			mockMfaStatus(200, opsStatus)
			const response = await runAppProxyGates(createRequest("/admin/payments", cookie))
			expect(response.status).toBe(307)
			expect(response.headers.get("location")).toBe("https://app.example.test/admin/messages")
		})

		it("redirects an RSC request and a prefetch too (client navigation)", async () => {
			mockMfaStatus(200, opsStatus)
			const rsc = await runAppProxyGates(
				createRequest("/admin/settings?_rsc=1abc", cookie, { rsc: "1" })
			)
			expect(rsc.status).toBe(307)
			expect(rsc.headers.get("location")).toBe("https://app.example.test/admin/messages")
			const prefetch = await runAppProxyGates(
				createRequest("/admin/tokens", cookie, { "rsc": "1", "next-router-prefetch": "1" })
			)
			expect(prefetch.status).toBe(307)
		})

		it("lets an allow-listed path through", async () => {
			mockMfaStatus(200, opsStatus)
			for (const path of ["/admin/messages", "/admin/professionals/u1", "/admin/security"]) {
				const response = await runAppProxyGates(createRequest(path, cookie, { rsc: "1" }))
				expect(response.status).toBe(200)
			}
		})

		it("never restricts another role", async () => {
			mockMfaStatus(200, { enabled: true, mfaVerified: true, adminAllowList: false })
			const response = await runAppProxyGates(createRequest("/admin/payments", cookie))
			expect(response.status).toBe(200)
		})

		it("leaves a request with no session to the layout's sign-in redirect", async () => {
			const fetchSpy = vi.fn()
			vi.stubGlobal("fetch", fetchSpy)
			const response = await runAppProxyGates(createRequest("/admin/payments"))
			expect(response.status).toBe(200)
			expect(fetchSpy).not.toHaveBeenCalled()
		})

		it("MFA still comes first", async () => {
			mockMfaStatus(200, { enabled: true, mfaVerified: false, adminAllowList: true })
			const response = await runAppProxyGates(createRequest("/admin/payments", cookie))
			expect(response.headers.get("location")).toBe("https://app.example.test/mfa")
		})

		it("sends Operations Admin from /dashboard to the QChat inbox before rendering (hard load and RSC)", async () => {
			mockMfaStatus(200, opsStatus)
			for (const [path, headers] of [
				["/dashboard", {}],
				["/dashboard/", {}],
				["/dashboard?_rsc=1abc", { rsc: "1" }],
			] as const) {
				const response = await runAppProxyGates(createRequest(path, cookie, headers))
				expect(response.status).toBe(307)
				expect(response.headers.get("location")).toBe("https://app.example.test/admin/messages")
			}
		})

		it("leaves /dashboard alone for every other role and for other paths", async () => {
			mockMfaStatus(200, { enabled: true, mfaVerified: true, adminAllowList: false })
			expect((await runAppProxyGates(createRequest("/dashboard", cookie))).status).toBe(200)
			resetMfaStatusCacheForTests()
			mockMfaStatus(200, opsStatus)
			for (const path of ["/dashboard/settings", "/profile"]) {
				expect((await runAppProxyGates(createRequest(path, cookie))).status).toBe(200)
			}
		})

		it("MFA comes first on /dashboard too", async () => {
			mockMfaStatus(200, { enabled: true, mfaVerified: false, adminAllowList: true })
			const response = await runAppProxyGates(createRequest("/dashboard", cookie))
			expect(response.headers.get("location")).toBe("https://app.example.test/mfa")
		})

		it("re-reads the role on /admin after 15 s even while MFA status is cached", async () => {
			vi.useFakeTimers()
			try {
				mockMfaStatus(200, { enabled: true, mfaVerified: true, adminAllowList: false })
				expect((await runAppProxyGates(createRequest("/admin/payments", cookie))).status).toBe(200)
				vi.advanceTimersByTime(16_000)
				mockMfaStatus(200, opsStatus)
				const response = await runAppProxyGates(createRequest("/admin/payments", cookie))
				expect(response.status).toBe(307)
				expect(fetch).toHaveBeenCalledTimes(1)
			} finally {
				vi.useRealTimers()
			}
		})
	})
})
