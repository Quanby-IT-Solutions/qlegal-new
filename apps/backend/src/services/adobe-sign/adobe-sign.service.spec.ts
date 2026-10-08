import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { adobeRetryAfterMs, AdobeSignService } from "./adobe-sign.service"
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

describe("AdobeSignService 429 throttling", () => {
	let originalFetch: typeof fetch
	let service: AdobeSignService

	const okResponse = () => ({
		ok: true,
		status: 200,
		headers: new Headers(),
		body: null,
		json: async () => ({ status: "authoring", hasFormFieldData: false, participantSets: [] }),
	})
	const throttled = (retryAfter?: string) => ({
		ok: false,
		status: 429,
		headers: new Headers(retryAfter ? { "retry-after": retryAfter } : {}),
		body: null,
		json: async () => ({ code: "THROTTLING_TOO_FREQUENT_POLLING", message: "slow down" }),
	})

	beforeEach(() => {
		jest.useFakeTimers()
		jest.clearAllMocks()
		originalFetch = global.fetch
		service = new AdobeSignService(
			{
				baseUrl: "https://api.sg1.adobesign.com",
				authHeaders: jest.fn().mockResolvedValue({ Authorization: "Bearer t" }),
			} as unknown as AdobeSignAuthService,
			{ getAccessToken: jest.fn() } as unknown as AdobeSignSubOrgTokenCache
		)
		jest.spyOn(resolver, "resolveAdobeSignCredentialsForEmail").mockResolvedValue(null)
	})

	afterEach(() => {
		jest.useRealTimers()
		global.fetch = originalFetch
	})

	it("retries a 429 and succeeds once Adobe stops throttling", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValueOnce(throttled())
			.mockResolvedValue(okResponse()) as unknown as typeof fetch

		const pending = service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "e@x.test" })
		await jest.runAllTimersAsync()

		await expect(pending).resolves.toMatchObject({ status: "authoring" })
		// agreement GET: 429 then retry = 2 calls, plus the members GET = 3 total
		expect((global.fetch as jest.Mock).mock.calls.length).toBe(3)
	})

	it("gives up after the retry budget and surfaces the 429 error", async () => {
		global.fetch = jest.fn().mockResolvedValue(throttled()) as unknown as typeof fetch

		const pending = service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "e@x.test" })
		const assertion = expect(pending).rejects.toThrow(/429 THROTTLING_TOO_FREQUENT_POLLING/)
		await jest.runAllTimersAsync()
		await assertion
	})

	it("coalesces concurrent status reads for the same agreement into one fetch pair", async () => {
		global.fetch = jest.fn().mockResolvedValue(okResponse()) as unknown as typeof fetch

		const a = service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "e@x.test" })
		const b = service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "E@x.test" })
		await Promise.all([a, b])

		expect((global.fetch as jest.Mock).mock.calls.length).toBe(2) // agreement + members, once
	})

	it("does not cache across sequential calls (status changes after send must be seen)", async () => {
		global.fetch = jest.fn().mockResolvedValue(okResponse()) as unknown as typeof fetch

		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "e@x.test" })
		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "e@x.test" })

		expect((global.fetch as jest.Mock).mock.calls.length).toBe(4)
	})

	it("parses Retry-After as seconds, as an HTTP date, and caps it", () => {
		expect(adobeRetryAfterMs({ headers: new Headers({ "retry-after": "3" }) })).toBe(3000)
		expect(adobeRetryAfterMs({ headers: new Headers({ "retry-after": "999" }) })).toBe(10000)
		expect(adobeRetryAfterMs({ headers: new Headers() })).toBeNull()
		expect(adobeRetryAfterMs({ headers: new Headers({ "retry-after": "garbage" }) })).toBeNull()
		const soon = new Date(Date.now() + 2000).toUTCString()
		const parsed = adobeRetryAfterMs({ headers: new Headers({ "retry-after": soon }) })
		expect(parsed).toBeGreaterThan(0)
		expect(parsed).toBeLessThanOrEqual(2000)
	})
})
