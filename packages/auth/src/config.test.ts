import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
	applyUserCreateDefaults,
	assertProductionOAuthConfig,
	resolveAuthCookieCleanupTargets,
	resolveUseSecureCookies,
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

describe("ATH-6 email verification", () => {
	it("does not force emailVerified on user create", () => {
		expect(applyUserCreateDefaults({ emailVerified: false }).emailVerified).toBe(false)
		expect(applyUserCreateDefaults({ emailVerified: true }).emailVerified).toBe(true)
		expect(applyUserCreateDefaults({ name: "Ada" }).emailMfaEnabled).toBe(false)
		expect("emailVerified" in applyUserCreateDefaults({ name: "Ada" })).toBe(false)
	})

	it("requires email verification in Better Auth config", () => {
		const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "config.ts"), "utf8")
		expect(source).toMatch(/requireEmailVerification:\s*true/)
		expect(source).not.toMatch(/emailVerified:\s*true/)
	})
})
