import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
	assertProductionOAuthConfig,
	authCookieNamesForSignOut,
	clearAuthLifecycleHandlers,
	collectPresentAuthCookieNames,
	diagnoseGoogleOAuth,
	ensurePlatformUserForAuthSession,
	normalizeTrustedOrigins,
	notifyPasswordResetEmail,
	resolveAuthCookieCleanupTargets,
	resolveBetterAuthBaseURL,
	resolveParentDomainSessionCookieCleanupTargets,
	resolveRequestAuthOrigin,
	resolveSignOutCookieDomains,
	resolveSignOutCookiePaths,
	resolveUseSecureCookies,
	rewriteAuthUrlForPlatform,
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
				"http://localhost:3201",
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

describe("collectPresentAuthCookieNames", () => {
	it("returns Better Auth cookie names from the Cookie header", () => {
		expect(
			collectPresentAuthCookieNames(
				"__Secure-better-auth.session-token.0=abc; theme=dark; better-auth.state=xyz"
			)
		).toEqual(["__Secure-better-auth.session-token.0", "better-auth.state"])
	})

	it("returns an empty list when the header is missing", () => {
		expect(collectPresentAuthCookieNames(null)).toEqual([])
		expect(collectPresentAuthCookieNames(undefined)).toEqual([])
	})
})

describe("authCookieNamesForSignOut", () => {
	it("expires both secure and plain spellings without chunk fan-out for state cookies", () => {
		const names = authCookieNamesForSignOut("__Secure-better-auth.state")
		expect(names).toEqual(
			expect.arrayContaining(["__Secure-better-auth.state", "better-auth.state"])
		)
		expect(names.some(name => name.includes(".0"))).toBe(false)
	})

	it("includes chunked session cookie spellings", () => {
		const names = authCookieNamesForSignOut("__Secure-better-auth.session_token")
		expect(names).toEqual(
			expect.arrayContaining([
				"__Secure-better-auth.session-token.0",
				"better-auth.session-token.1",
			])
		)
	})
})

describe("resolveSignOutCookieDomains", () => {
	it("always includes host-only and legacy parent domains", () => {
		expect(resolveSignOutCookieDomains()).toEqual([undefined, ".quanbyit.com", ".quanbyai.com"])
	})

	it("includes the configured cross-subdomain cookie domain when set", () => {
		expect(resolveSignOutCookieDomains(".example.com")).toEqual([
			undefined,
			".example.com",
			".quanbyit.com",
			".quanbyai.com",
		])
	})
})

describe("resolveSignOutCookiePaths", () => {
	it("covers every path where stale auth cookies may have been created", () => {
		expect(resolveSignOutCookiePaths()).toEqual(["/", "/api", "/api/v1", "/api/v1/auth"])
	})
})

describe("resolveParentDomainSessionCookieCleanupTargets", () => {
	it("clears parent-domain session leftovers without targeting fresh host-only sessions", () => {
		const targets = resolveParentDomainSessionCookieCleanupTargets(".quanbyit.com")

		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session_token",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets).toContainEqual({
			name: "better-auth.session-token",
			domain: ".quanbyai.com",
			path: "/api/v1/auth",
		})
		expect(targets).not.toContainEqual({
			name: "__Secure-better-auth.session-token.0",
			domain: ".quanbyai.com",
			path: "/api/v1/auth",
		})
		expect(targets).not.toContainEqual({
			name: "__Secure-better-auth.session_token",
			domain: undefined,
			path: "/",
		})
	})

	it("only includes chunked session names when they were present on the request", () => {
		const targets = resolveParentDomainSessionCookieCleanupTargets(".quanbyit.com", [
			"__Secure-better-auth.session_token.0",
			"better-auth.state",
		])

		expect(targets).toContainEqual({
			name: "__Secure-better-auth.session_token.0",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets).not.toContainEqual({
			name: "__Secure-better-auth.session_token.1",
			domain: ".quanbyit.com",
			path: "/",
		})
		expect(targets).not.toContainEqual({
			name: "better-auth.state",
			domain: ".quanbyit.com",
			path: "/",
		})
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

describe("mobile auth plugin configuration", () => {
	const source = readFileSync(new URL("./config.ts", import.meta.url), "utf8")

	it("registers bearer auth so native clients receive set-auth-token", () => {
		expect(source).toContain('import { bearer, emailOTP, openAPI } from "better-auth/plugins"')
		expect(source).toContain("bearer({ requireSignature: false })")
		expect(source).toContain("set-auth-token")
	})

	it("registers email OTP routes used by mobile onboarding", () => {
		expect(source).toContain("emailOTP({")
		expect(source).toMatch(/storeOTP:\s*"hashed"/)
		expect(source).toMatch(/disableSignUp:\s*false/)
		expect(source).toContain("await notifySignInOtpEmail({ email, otp, type })")
	})
})

describe("resolveRequestAuthOrigin", () => {
	it("uses an allowlisted request Origin before the configured fallback URL", () => {
		expect(
			resolveRequestAuthOrigin({
				headers: { origin: "https://merged-notarioph.quanbyit.com" },
				configuredBaseUrl: "https://merged-qlegal.quanbyit.com",
				trustedOrigins: [
					"https://merged-qlegal.quanbyit.com",
					"https://merged-notarioph.quanbyit.com",
				],
				nodeEnv: "production",
			})
		).toBe("https://merged-notarioph.quanbyit.com")
	})

	it("rejects an untrusted Origin and falls back to configured base URL", () => {
		expect(
			resolveRequestAuthOrigin({
				headers: { origin: "https://evil.example" },
				configuredBaseUrl: "https://merged-qlegal.quanbyit.com",
				trustedOrigins: ["https://merged-qlegal.quanbyit.com"],
				nodeEnv: "production",
			})
		).toBe("https://merged-qlegal.quanbyit.com")
	})

	it("uses allowlisted forwarded host and proto for same-origin nginx proxy requests", () => {
		expect(
			resolveRequestAuthOrigin({
				headers: {
					"x-forwarded-host": "merged-notarioph.quanbyit.com",
					"x-forwarded-proto": "https",
				},
				configuredBaseUrl: "https://merged-qlegal.quanbyit.com",
				trustedOrigins: [
					"https://merged-qlegal.quanbyit.com",
					"https://merged-notarioph.quanbyit.com",
				],
				nodeEnv: "production",
			})
		).toBe("https://merged-notarioph.quanbyit.com")
	})

	it("normalizes trusted origins by trimming trailing slashes and dropping invalid entries", () => {
		expect(
			normalizeTrustedOrigins(
				" https://merged-qlegal.quanbyit.com/,not-a-url,https://merged-notarioph.quanbyit.com "
			)
		).toEqual(["https://merged-qlegal.quanbyit.com", "https://merged-notarioph.quanbyit.com"])
	})
})

describe("resolveBetterAuthBaseURL", () => {
	it("uses a request-specific base URL before the configured fallback", () => {
		expect(resolveBetterAuthBaseURL("https://merged-notarioph.quanbyit.com/oauth/callback")).toBe(
			"https://merged-notarioph.quanbyit.com"
		)
	})
})

describe("ensurePlatformUserForAuthSession", () => {
	it("attaches the current platform user row to the normalized-email global profile", async () => {
		const attachUserToGlobalProfile = vi.fn(async () => undefined)
		const db = {
			select: vi.fn(() => ({
				from: vi.fn(() => ({
					where: vi.fn(() => ({
						limit: vi.fn(async () => [
							{
								id: "notarioph-user",
								platformId: "notarioph",
								globalProfileId: null,
								email: "iceiceicebell@gmail.com",
								name: "Vencent Quiambao",
								image: null,
								emailVerified: true,
								emailMfaEnabled: false,
							},
						]),
					})),
				})),
			})),
		}
		const globalProfileStore = {
			findGlobalProfileByNormalizedEmail: vi.fn(async () => ({
				id: "global-profile-1",
				normalizedEmail: "iceiceicebell@gmail.com",
			})),
			createGlobalProfile: vi.fn(),
			updateGlobalProfile: vi.fn(async () => undefined),
			linkAuthAccount: vi.fn(async () => undefined),
			attachUserToGlobalProfile,
		}

		await expect(
			ensurePlatformUserForAuthSession(db as never, globalProfileStore as never, {
				userId: "notarioph-user",
				platformId: "notarioph",
			})
		).resolves.toBe("notarioph-user")

		expect(attachUserToGlobalProfile).toHaveBeenCalledWith({
			userId: "notarioph-user",
			globalProfileId: "global-profile-1",
		})
	})

	it("reattaches an existing platform user row to the authenticated user's global profile", async () => {
		const attachUserToGlobalProfile = vi.fn(async () => undefined)
		const selectResults = [
			[
				{
					id: "qlegal-user",
					platformId: "qlegal",
					globalProfileId: "global-profile-1",
					email: "iceiceicebell@gmail.com",
					name: "Vencent Quiambao",
					image: null,
					emailVerified: true,
					emailMfaEnabled: false,
				},
			],
			[{ id: "notarioph-user" }],
			[],
		]
		const db = {
			select: vi.fn(() => {
				const result = selectResults.shift() ?? []
				return {
					from: vi.fn(() => ({
						where: vi.fn(() =>
							Object.assign(Promise.resolve(result), {
								limit: vi.fn(async () => result),
							})
						),
					})),
				}
			}),
		}
		const globalProfileStore = {
			findGlobalProfileByNormalizedEmail: vi.fn(async () => ({
				id: "global-profile-1",
				normalizedEmail: "iceiceicebell@gmail.com",
			})),
			createGlobalProfile: vi.fn(),
			updateGlobalProfile: vi.fn(async () => undefined),
			linkAuthAccount: vi.fn(async () => undefined),
			attachUserToGlobalProfile,
		}

		await expect(
			ensurePlatformUserForAuthSession(db as never, globalProfileStore as never, {
				userId: "qlegal-user",
				platformId: "notarioph",
			})
		).resolves.toBe("notarioph-user")

		expect(attachUserToGlobalProfile).toHaveBeenCalledWith({
			userId: "qlegal-user",
			globalProfileId: "global-profile-1",
		})
		expect(attachUserToGlobalProfile).toHaveBeenCalledWith({
			userId: "notarioph-user",
			globalProfileId: "global-profile-1",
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
				betterAuthUrl: "http://localhost:3201",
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
				baseURL: "http://localhost:3201",
			})
		).toBe(false)

		expect(
			resolveUseSecureCookies({
				nodeEnv: undefined,
				baseURL: "http://localhost:3201",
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

describe("BEN-6 passwordless onboarding configuration", () => {
	const source = readFileSync(new URL("./config.ts", import.meta.url), "utf8")

	it("registers emailOTP, without which onboarding cannot create an account", () => {
		// The gap this closed: no route in the system accepted a bare email, so Annex A
		// screen 5 refused every address and no user reached screen 6 (`WN-088`).
		expect(source).toContain("emailOTP({")
	})

	it("stores one-time codes hashed, never in clear text", () => {
		// **The plugin default is `"plain"`.** Inheriting it would put a live credential in
		// the database readable by anyone with a copy of it — the exact posture the existing
		// EmailVerificationService avoids by peppering its own OTPs.
		expect(source).toMatch(/storeOTP:\s*"hashed"/)
		expect(source).not.toMatch(/storeOTP:\s*"plain"/)
	})

	it("allows sign-up, which is the entire point of registering it", () => {
		// With `true` the plugin signs existing users in and leaves onboarding exactly as
		// broken as it was — a change that would pass every other test here.
		expect(source).toMatch(/disableSignUp:\s*false/)
	})

	it("bounds guessing of a six-digit code", () => {
		expect(source).toMatch(/allowedAttempts:\s*3/)
	})

	it("rate-limits the two anonymous routes that send mail and create accounts", () => {
		// Enabled explicitly: Better Auth's default limiter is on in production and off
		// everywhere else, so the limit that matters most would be absent from every
		// environment it could be tested in.
		expect(source).toMatch(/rateLimit:\s*\{\s*\n\s*enabled:\s*true/)
		expect(source).toContain('"/email-otp/send-verification-otp": { window: 60, max: 5 }')
		expect(source).toContain('"/sign-in/email-otp": { window: 60, max: 10 }')
	})

	it("delegates sending rather than reaching for the backend's mail adapter", () => {
		expect(source).toContain("await notifySignInOtpEmail({ email, otp, type })")
	})
})

describe("diagnoseGoogleOAuth", () => {
	const valid = {
		clientId: "1234567890-abcdef.apps.googleusercontent.com",
		clientSecret: "GOCSPX-realsecret",
	}

	it("reports nothing wrong when both are properly set", () => {
		expect(diagnoseGoogleOAuth(valid)).toBeNull()
	})

	it("tells 'unset' apart from 'set, but wrong'", () => {
		// The distinction the silent version could not make: running deliberately without
		// Google and shipping a typo produced identical behaviour and no log line.
		expect(diagnoseGoogleOAuth({ clientId: undefined, clientSecret: undefined })).toBe("absent")
		expect(diagnoseGoogleOAuth({ clientId: valid.clientId, clientSecret: undefined })).toBe(
			"partial"
		)
		expect(diagnoseGoogleOAuth({ clientId: undefined, clientSecret: valid.clientSecret })).toBe(
			"partial"
		)
	})

	it("catches a value copied from .env.example and never replaced", () => {
		expect(
			diagnoseGoogleOAuth({ clientId: "your-google-client-id", clientSecret: "your-secret" })
		).toBe("placeholder")
	})

	it("catches a secret pasted into the client id's place", () => {
		// The commonest way to get this wrong, and previously indistinguishable from "off".
		expect(
			diagnoseGoogleOAuth({ clientId: "GOCSPX-realsecret", clientSecret: valid.clientSecret })
		).toBe("malformed-client-id")
	})

	it("ignores surrounding whitespace rather than reading it as a value", () => {
		expect(
			diagnoseGoogleOAuth({
				clientId: `  ${valid.clientId}  `,
				clientSecret: `  ${valid.clientSecret}  `,
			})
		).toBeNull()
		expect(diagnoseGoogleOAuth({ clientId: "   ", clientSecret: "   " })).toBe("absent")
	})
})

describe("rewriteAuthUrlForPlatform", () => {
	it("rewrites Notario reset URLs to the Notario trusted origin", () => {
		const url = rewriteAuthUrlForPlatform(
			"https://merged-qlegal.quanbyit.com/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password",
			{
				platformId: "notarioph",
				trustedOrigins: [
					"https://merged-qlegal.quanbyit.com",
					"https://merged-notarioph.quanbyit.com",
				],
			}
		)

		expect(url).toBe(
			"https://merged-notarioph.quanbyit.com/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password"
		)
	})

	it("leaves QLegal reset URLs on the QLegal trusted origin", () => {
		const url = rewriteAuthUrlForPlatform(
			"https://merged-qlegal.quanbyit.com/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password",
			{
				platformId: "qlegal",
				trustedOrigins: [
					"https://merged-qlegal.quanbyit.com",
					"https://merged-notarioph.quanbyit.com",
				],
			}
		)

		expect(url).toBe(
			"https://merged-qlegal.quanbyit.com/api/v1/auth/reset-password/tok?callbackURL=%2Freset-password"
		)
	})
})
