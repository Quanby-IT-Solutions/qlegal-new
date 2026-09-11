import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"
import * as resolver from "./lib/resolve-adobe-sign-credentials"

// AdobeSignAuthService (imported statically by adobe-sign.service.ts) pulls in the
// real @/config/env.config, which itself imports the ESM-only @t3-oss/env-core —
// unrunnable under this project's Jest transform config. Mocking env.config here
// (same pattern already used by resolve-adobe-sign-credentials.spec.ts) keeps that
// real module out of the import graph; nothing in this spec calls into the real
// AdobeSignAuthService, so only its module-load-time import needs to resolve.
jest.mock("@/config/env.config", () => ({
	env: {},
	adobeSignConfigured: jest.fn(),
	adobeSignOAuthAppConfigured: jest.fn(),
}))

// AdobeSignSubOrgTokenCache (statically imported by adobe-sign.service.ts) pulls in
// @repo/db/schema and @/common/database/database.client at module load time, and the
// latter throws unless DATABASE_URL is set. Same mocking pattern already used by
// adobe-sign-sub-org-token-cache.spec.ts — nothing in this spec touches the real db.
jest.mock("@repo/db/schema", () => ({
	adobeSignSubOrgCredentials: {
		subOrgId: "adobe_sign_sub_org_credentials.sub_org_id",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn() },
}))

jest.mock("./lib/resolve-adobe-sign-credentials")

describe("AdobeSignService request routing", () => {
	let originalFetch: typeof fetch
	let auth: AdobeSignAuthService
	let subOrgTokenCache: AdobeSignSubOrgTokenCache
	let service: AdobeSignService

	beforeEach(() => {
		jest.clearAllMocks()
		originalFetch = global.fetch
		auth = {
			baseUrl: "https://api.sg1.adobesign.com",
			authHeaders: jest.fn().mockResolvedValue({ Authorization: "Bearer parent-token" }),
		} as unknown as AdobeSignAuthService
		subOrgTokenCache = {
			getAccessToken: jest.fn().mockResolvedValue("sub-org-token"),
		} as unknown as AdobeSignSubOrgTokenCache
		service = new AdobeSignService(auth, subOrgTokenCache)
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			// getAgreementStatus() (untouched by this task) fetches both the agreement and its
			// members concurrently and reads members.participantSets — include it here (even
			// though this suite only cares about request() routing) so that pre-existing,
			// out-of-scope method doesn't throw on an incomplete fixture.
			json: async () => ({ status: "authoring", hasFormFieldData: false, participantSets: [] }),
		}) as unknown as typeof fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("uses the global AdobeSignAuthService when the ENP has no sub-org Adobe credentials", async () => {
		jest.spyOn(resolver, "resolveAdobeSignCredentialsForEmail").mockResolvedValue({
			source: "parent",
			oauthClientId: "x",
			oauthClientSecret: "y",
			oauthRefreshToken: "z",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})

		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "enp@solo.test" })

		expect(auth.authHeaders).toHaveBeenCalled()
		expect(subOrgTokenCache.getAccessToken).not.toHaveBeenCalled()
		const [url] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toContain("https://api.sg1.adobesign.com")
	})

	it("uses the sub-org token cache and the firm's own API base URL when configured", async () => {
		jest.spyOn(resolver, "resolveAdobeSignCredentialsForEmail").mockResolvedValue({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: "firm-refresh-token",
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})

		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "enp@firm.test" })

		expect(subOrgTokenCache.getAccessToken).toHaveBeenCalledWith(
			expect.objectContaining({ subOrgId: "firm-org-1" })
		)
		expect(auth.authHeaders).not.toHaveBeenCalled()
		const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toContain("https://api.na1.adobesign.com")
		expect(init.headers.Authorization).toBe("Bearer sub-org-token")
		expect(init.headers["x-api-user"]).toBe("email:enp@firm.test")
	})
})
