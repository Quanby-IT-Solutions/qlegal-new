import { afterEach, describe, expect, it, vi } from "vitest"

import {
	assertProductionOAuthConfig,
	clearAuthLifecycleHandlers,
	notifyPasswordResetEmail,
	resolveAuthCookieCleanupTargets,
	resolveUseSecureCookies,
	setAuthLifecycleHandlers,
	shouldClearAuthCookiesBeforePath,
} from "./config.js"

describe("resolveAuthCookieCleanupTargets", () => {
	it("expires auth cookies across auth paths, configured parent domains, and secure variants", () => {
		const targets = resolveAuthCookieCleanupTargets({
			authCookieNames: ["better-auth.state", "better-auth.oauth_state"],
			origins: [
				"https://stg-qlegal.quanbyai.com",
				"https://causal-clapping-urgent.ngrok-free.dev",
				"http://localhost:3001",
			],
		})

		expect(targets).toContainEqual({
			name: "better-auth.state",
			domain: undefined,
			path: "/api/v1/auth",
		})
		expect(targets).toContainEqual({
			name: "better-auth.state",
			domain: ".quanbyai.com",
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "better-auth.oauth_state",
			domain: ".ngrok-free.dev",
			path: "/api/v1/auth",
		})
		expect(targets).toContainEqual({
			name: "__Secure-better-auth.state",
			domain: ".quanbyai.com",
			path: "/",
		})
		expect(targets).not.toContainEqual({
			name: "better-auth.state",
			domain: ".localhost",
			path: "/",
		})
	})

	it("includes stale session cookies so broken browser profiles can recover without manual clearing", () => {
		const targets = resolveAuthCookieCleanupTargets({
			authCookieNames: ["__Secure-better-auth.session_token"],
			origins: ["https://stg-qlegal.quanbyai.com"],
		})

		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session_token",
			domain: undefined,
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "better-auth.session_token",
			domain: undefined,
			path: "/api/v1/auth",
		})
		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session_token",
			domain: ".quanbyai.com",
			path: "/api",
		})
	})

	it("expires chunked hyphen session cookies on host and .quanbyit.com leftovers", () => {
		const targets = resolveAuthCookieCleanupTargets({
			authCookieNames: ["__Secure-better-auth.session_token", "__Secure-better-auth.state"],
			origins: ["https://stg-qlegal.quanbyit.com"],
			cookieDomain: ".quanbyit.com",
		})

		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session-token.0",
			domain: undefined,
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session-token.1",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "better-auth.session_token",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "__Secure-better-auth.state",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets.some(target => target.name.startsWith("--Secure-"))).toBe(false)
	})
})

describe("shouldClearAuthCookiesBeforePath", () => {
	it("clears stale HttpOnly auth cookies before every new browser sign-in flow", () => {
		expect(shouldClearAuthCookiesBeforePath("/sign-in/social")).toBe(true)
		expect(shouldClearAuthCookiesBeforePath("/sign-in/email")).toBe(true)
		expect(shouldClearAuthCookiesBeforePath("/sign-up/email")).toBe(true)
	})

	it("does not clear cookies before unrelated auth endpoints", () => {
		expect(shouldClearAuthCookiesBeforePath("/get-session")).toBe(false)
		expect(shouldClearAuthCookiesBeforePath("/callback/google")).toBe(false)
		expect(shouldClearAuthCookiesBeforePath("/request-password-reset")).toBe(false)
		expect(shouldClearAuthCookiesBeforePath("/reset-password")).toBe(false)
		expect(shouldClearAuthCookiesBeforePath(undefined)).toBe(false)
	})
})

describe("assertProductionOAuthConfig (ATH-5)", () => {
	it("requires an HTTPS Better Auth URL in production regardless of Google OAuth", () => {
		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: undefined,
			})
		).toThrow("BETTER_AUTH_URL is required in production")

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: "http://stg-qlegal.quanbyai.com",
			})
		).toThrow("BETTER_AUTH_URL must use https:// in production")

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: "https://stg-qlegal.quanbyai.com",
			})
		).not.toThrow()
	})

	it("does not change development http / unset URL behaviour", () => {
		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "development",
				betterAuthUrl: undefined,
			})
		).not.toThrow()

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "development",
				betterAuthUrl: "http://localhost:3001",
			})
		).not.toThrow()

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: undefined,
				betterAuthUrl: undefined,
			})
		).not.toThrow()
	})
})

describe("resolveUseSecureCookies (ATH-5)", () => {
	it("forces Secure cookies in production even when baseURL is missing", () => {
		expect(
			resolveUseSecureCookies({
				nodeEnv: "production",
				baseURL: undefined,
			})
		).toBe(true)
	})

	it("keeps Secure cookies when production has an https baseURL", () => {
		expect(
			resolveUseSecureCookies({
				nodeEnv: "production",
				baseURL: "https://stg-qlegal.quanbyai.com",
			})
		).toBe(true)
	})

	it("leaves local http development non-Secure (Google/local login unchanged)", () => {
		expect(
			resolveUseSecureCookies({
				nodeEnv: "development",
				baseURL: "http://localhost:3001",
			})
		).toBe(false)

		expect(
			resolveUseSecureCookies({
				nodeEnv: undefined,
				baseURL: "http://localhost:3001",
			})
		).toBe(false)
	})

	it("enables Secure cookies for https tunnels in non-production", () => {
		expect(
			resolveUseSecureCookies({
				nodeEnv: "development",
				baseURL: "https://causal-clapping-urgent.ngrok-free.dev",
			})
		).toBe(true)
	})
})

describe("notifyPasswordResetEmail", () => {
	afterEach(() => {
		clearAuthLifecycleHandlers()
	})

	it("delivers the reset URL through the registered backend handler", async () => {
		const onPasswordResetEmail = vi.fn()
		setAuthLifecycleHandlers({ onPasswordResetEmail })

		await notifyPasswordResetEmail({
			user: { id: "user-1", email: "enp@example.com", name: "ENP" },
			url: "https://app.example.test/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password",
		})

		expect(onPasswordResetEmail).toHaveBeenCalledWith({
			user: { id: "user-1", email: "enp@example.com", name: "ENP" },
			url: "https://app.example.test/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password",
		})
	})

	it("does not throw when no handler is registered", async () => {
		await expect(
			notifyPasswordResetEmail({
				user: { id: "user-1", email: "enp@example.com", name: "ENP" },
				url: "https://app.example.test/reset",
			})
		).resolves.toBeUndefined()
	})
})
