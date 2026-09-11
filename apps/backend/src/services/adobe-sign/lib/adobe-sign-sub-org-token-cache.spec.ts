import { db } from "@/common/database/database.client"

import { AdobeSignSubOrgTokenCache } from "./adobe-sign-sub-org-token-cache"
import type { AdobeSignApiCredentials } from "./resolve-adobe-sign-credentials"

jest.mock("@/config/env.config", () => ({
	env: { DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" },
}))

jest.mock("@repo/db/schema", () => ({
	adobeSignSubOrgCredentials: {
		subOrgId: "adobe_sign_sub_org_credentials.sub_org_id",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn() },
}))

function mockUpdate() {
	const query = { set: jest.fn(), where: jest.fn() }
	query.set.mockReturnValue(query)
	query.where.mockResolvedValue(undefined)
	;(db.update as jest.Mock).mockReturnValue(query)
	return query
}

function creds(overrides: Partial<AdobeSignApiCredentials> = {}): AdobeSignApiCredentials {
	return {
		source: "sub-org",
		oauthClientId: "firm-client-id",
		oauthClientSecret: "firm-client-secret",
		oauthRefreshToken: "firm-refresh-token",
		apiBaseUrl: "https://api.na1.adobesign.com",
		subOrgId: "firm-org-1",
		...overrides,
	}
}

describe("AdobeSignSubOrgTokenCache", () => {
	let originalFetch: typeof fetch

	beforeEach(() => {
		jest.clearAllMocks()
		originalFetch = global.fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("throws when the sub-org has no refresh token yet (consent flow not completed)", async () => {
		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds({ oauthRefreshToken: null }))).rejects.toThrow(
			"has not completed the Adobe Sign consent flow"
		)
	})

	it("refreshes and returns an access token", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ access_token: "fresh-token", expires_in: 3600 }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds())).resolves.toBe("fresh-token")
		expect(global.fetch).toHaveBeenCalledTimes(1)
		const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toBe("https://secure.na1.adobesign.com/oauth/v2/refresh")
		expect(init.body.toString()).toContain("refresh_token=firm-refresh-token")
	})

	it("caches the access token and does not re-fetch until it expires", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ access_token: "fresh-token", expires_in: 3600 }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await cache.getAccessToken(creds())
		await cache.getAccessToken(creds())
		expect(global.fetch).toHaveBeenCalledTimes(1)
	})

	it("persists a rotated refresh token back to the sub-org's DB row", async () => {
		const updateQuery = mockUpdate()
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				access_token: "fresh-token",
				refresh_token: "rotated-refresh-token",
				expires_in: 3600,
			}),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await cache.getAccessToken(creds())

		expect(db.update).toHaveBeenCalled()
		const setArg = updateQuery.set.mock.calls[0]?.[0] as { oauthRefreshTokenEncrypted: string }
		expect(setArg.oauthRefreshTokenEncrypted).not.toBe("rotated-refresh-token")
		expect(setArg.oauthRefreshTokenEncrypted.startsWith("qlegal:v1:aes-256-gcm:")).toBe(true)
	})

	it("throws when Adobe's refresh call fails", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: false,
			status: 401,
			json: async () => ({ error: "invalid_grant" }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds())).rejects.toThrow("Adobe Sign OAuth token refresh failed")
	})
})
