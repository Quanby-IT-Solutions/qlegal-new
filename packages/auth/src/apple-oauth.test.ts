import { describe, expect, it, vi } from "vitest"

import {
	APPLE_APP_BUNDLE_IDENTIFIER,
	APPLE_ORIGIN,
	APPLE_REVOKE_URL,
	appleTrustedOrigins,
	buildAppleProviderConfig,
	resolveAppleOAuthCredentials,
	revokeAppleToken,
} from "./apple-oauth.js"

const creds = { clientId: "com.quanbyit.qlegal.web", clientSecret: "jwt-secret-value" }

describe("resolveAppleOAuthCredentials", () => {
	it("is off by default", () => {
		expect(resolveAppleOAuthCredentials({})).toBeNull()
	})

	it("is off when only one of the pair is set", () => {
		expect(resolveAppleOAuthCredentials({ APPLE_CLIENT_ID: "a.b.c" })).toBeNull()
		expect(resolveAppleOAuthCredentials({ APPLE_CLIENT_SECRET: "s" })).toBeNull()
	})

	it("is off for blank and placeholder values", () => {
		expect(
			resolveAppleOAuthCredentials({ APPLE_CLIENT_ID: "  ", APPLE_CLIENT_SECRET: "s" })
		).toBeNull()
		expect(
			resolveAppleOAuthCredentials({
				APPLE_CLIENT_ID: "your-apple-service-id",
				APPLE_CLIENT_SECRET: "your-apple-client-secret-jwt",
			})
		).toBeNull()
	})

	it("is on when both are set, trimmed", () => {
		expect(
			resolveAppleOAuthCredentials({ APPLE_CLIENT_ID: " a.b.c ", APPLE_CLIENT_SECRET: " s " })
		).toEqual({ clientId: "a.b.c", clientSecret: "s" })
	})
})

describe("Apple provider config", () => {
	it("pins the app bundle identifier so on-device identity tokens verify", () => {
		expect(APPLE_APP_BUNDLE_IDENTIFIER).toBe("com.quanbyit.qlegal")
		expect(buildAppleProviderConfig(creds)).toEqual({
			...creds,
			appBundleIdentifier: "com.quanbyit.qlegal",
		})
	})

	it("trusts appleid.apple.com only when enabled", () => {
		expect(appleTrustedOrigins(creds)).toEqual([APPLE_ORIGIN])
		expect(APPLE_ORIGIN).toBe("https://appleid.apple.com")
		expect(appleTrustedOrigins(null)).toEqual([])
	})
})

describe("revokeAppleToken", () => {
	it("posts a form-encoded revoke request to Apple", async () => {
		const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })

		const result = await revokeAppleToken(
			{ ...creds, token: "refresh-abc", tokenTypeHint: "refresh_token" },
			fetchMock as unknown as typeof fetch
		)

		expect(result).toEqual({ revoked: true })
		expect(fetchMock).toHaveBeenCalledTimes(1)
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
		expect(url).toBe(APPLE_REVOKE_URL)
		expect(init.method).toBe("POST")
		expect((init.headers as Record<string, string>)["Content-Type"]).toBe(
			"application/x-www-form-urlencoded"
		)
		const body = new URLSearchParams(init.body as string)
		expect(Object.fromEntries(body)).toEqual({
			client_id: creds.clientId,
			client_secret: creds.clientSecret,
			token: "refresh-abc",
			token_type_hint: "refresh_token",
		})
	})

	it("reports a non-2xx as a failure without echoing secrets", async () => {
		const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 400 })
		const result = await revokeAppleToken(
			{ ...creds, token: "t", tokenTypeHint: "access_token" },
			fetchMock as unknown as typeof fetch
		)
		expect(result).toEqual({ revoked: false, reason: "HTTP 400" })
	})

	it("never throws on a network failure", async () => {
		const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed: jwt-secret-value"))
		const result = await revokeAppleToken(
			{ ...creds, token: "t", tokenTypeHint: "access_token" },
			fetchMock as unknown as typeof fetch
		)
		expect(result).toEqual({ revoked: false, reason: "TypeError" })
		expect(JSON.stringify(result)).not.toContain("jwt-secret-value")
	})
})
