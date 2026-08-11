import { describe, expect, it } from "vitest"

import { assertProductionOAuthConfig, resolveAuthCookieCleanupTargets } from "./config.js"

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

describe("assertProductionOAuthConfig", () => {
	it("requires an HTTPS Better Auth URL when Google OAuth is enabled in production", () => {
		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: undefined,
				googleOAuthEnabled: true,
			})
		).toThrow("BETTER_AUTH_URL is required")

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: "http://stg-qlegal.quanbyai.com",
				googleOAuthEnabled: true,
			})
		).toThrow("BETTER_AUTH_URL must use https://")
	})

	it("allows development and production without Google OAuth credentials", () => {
		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "development",
				betterAuthUrl: undefined,
				googleOAuthEnabled: true,
			})
		).not.toThrow()

		expect(() =>
			assertProductionOAuthConfig({
				nodeEnv: "production",
				betterAuthUrl: undefined,
				googleOAuthEnabled: false,
			})
		).not.toThrow()
	})
})
