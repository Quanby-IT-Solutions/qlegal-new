import { DoconchainAdapterService } from "./doconchain-adapter.service"
import {
	invalidatePersistedDoconchainApiTokensForEmail,
	loadPersistedDoconchainApiToken,
	persistDoconchainApiToken,
} from "./lib/doconchain-api-token-store"
import { recordEnpDoconchainOrgScopeByEmail } from "./lib/doconchain-org-scope"
import { resolveDoconchainApiCredentialsForEmail } from "./lib/resolve-doconchain-api-credentials"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_ORG_INVITE_CODE: "INVITE123",
		DOCONCHAIN_FORCE_GENERATED_TOKEN: "false",
		DOCONCHAIN_LOG_SENSITIVE: "false",
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
}))

jest.mock("./lib/resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
	resolveDoconchainApiCredentialsForSubOrganization: jest.fn(),
}))

jest.mock("./lib/doconchain-org-scope", () => ({
	...jest.requireActual("./lib/doconchain-org-scope"),
	recordEnpDoconchainOrgScopeByEmail: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("./lib/doconchain-api-token-store", () => ({
	loadPersistedDoconchainApiToken: jest.fn(),
	persistDoconchainApiToken: jest.fn().mockResolvedValue(undefined),
	invalidatePersistedDoconchainApiTokensForEmail: jest.fn().mockResolvedValue(undefined),
	doconchainApiTokenCacheKey: jest.fn(),
	doconchainApiTokenClientKeyFingerprint: jest.fn(),
}))

const resolveCredentialsMock = resolveDoconchainApiCredentialsForEmail as jest.Mock
const recordScopeMock = recordEnpDoconchainOrgScopeByEmail as jest.Mock
const loadPersistedMock = loadPersistedDoconchainApiToken as jest.Mock
const persistMock = persistDoconchainApiToken as jest.Mock
const invalidateMock = invalidatePersistedDoconchainApiTokensForEmail as jest.Mock

describe("DoconchainAdapterService token reuse + auth/verify", () => {
	const email = "enp@example.com"
	let fetchSpy: jest.SpyInstance
	let consoleSpy: jest.SpyInstance

	beforeEach(() => {
		jest.clearAllMocks()
		resolveCredentialsMock.mockResolvedValue({
			source: "parent",
			clientKey: "parent-key",
			clientSecret: "parent-secret",
		})
		fetchSpy = jest.spyOn(globalThis, "fetch")
		consoleSpy = jest.spyOn(console, "log").mockImplementation(() => undefined)
	})

	afterEach(() => {
		fetchSpy.mockRestore()
		consoleSpy.mockRestore()
	})

	it("reuses a verified DB token without calling /generate/token", async () => {
		const token = "persisted-bearer-token"
		loadPersistedMock.mockResolvedValue({
			token,
			expiresAtMs: Date.now() + 60 * 60 * 1000,
		})
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => JSON.stringify({ message: "Token is valid." }),
		} as Response)

		const service = new DoconchainAdapterService()
		const result = await service.getAccessToken(email, { preferGenerated: true })

		expect(result).toBe(token)
		expect(fetchSpy).toHaveBeenCalledTimes(1)
		expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("/api/v2/auth/verify")
		expect(persistMock).not.toHaveBeenCalled()
		expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("DC token DB cache hit"))
	})

	it("remints when auth/verify returns 401", async () => {
		loadPersistedMock.mockResolvedValue({
			token: "revoked-bearer",
			expiresAtMs: Date.now() + 60 * 60 * 1000,
		})
		fetchSpy
			.mockResolvedValueOnce({
				ok: false,
				status: 401,
				text: async () => "unauthorized",
			} as Response)
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				headers: { get: () => "application/json" },
				text: async () =>
					JSON.stringify({
						message: "Ok",
						data: { token: "fresh-bearer-token" },
					}),
				json: async () => ({
					message: "Ok",
					data: { token: "fresh-bearer-token" },
				}),
			} as unknown as Response)

		const service = new DoconchainAdapterService()
		// requestGenerateToken uses res.text + JSON.parse; stub enough of the mint path
		jest.spyOn(service as never, "requestGenerateToken" as never).mockResolvedValue({
			ok: true,
			token: "fresh-bearer-token",
			userId: null,
			json: {},
		} as never)

		const result = await service.getAccessToken(email, { preferGenerated: true })

		expect(result).toBe("fresh-bearer-token")
		expect(invalidateMock).toHaveBeenCalledWith(email)
		expect(persistMock).toHaveBeenCalledWith(
			expect.objectContaining({ email, token: "fresh-bearer-token" })
		)
		expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("rejected by auth/verify"))
		expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("DC token minted (cache miss)"))
	})

	it("reuses memory cache on second getAccessToken without verify or remint", async () => {
		loadPersistedMock.mockResolvedValue({
			token: "persisted-bearer-token",
			expiresAtMs: Date.now() + 60 * 60 * 1000,
		})
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => "{}",
		} as Response)

		const service = new DoconchainAdapterService()
		await service.getAccessToken(email, { preferGenerated: true })
		fetchSpy.mockClear()
		loadPersistedMock.mockClear()

		const second = await service.getAccessToken(email, { preferGenerated: true })

		expect(second).toBe("persisted-bearer-token")
		expect(fetchSpy).not.toHaveBeenCalled()
		expect(loadPersistedMock).not.toHaveBeenCalled()
		expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("DC token memory cache hit"))
	})

	it("force-remints on signing-session start and coalesces multi-doc Initiate All", async () => {
		loadPersistedMock.mockResolvedValue({
			token: "old-session-token",
			expiresAtMs: Date.now() + 60 * 60 * 1000,
		})
		invalidateMock.mockImplementation(async () => {
			loadPersistedMock.mockResolvedValue(null)
		})
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => "{}",
		} as Response)

		const service = new DoconchainAdapterService()
		jest.spyOn(service as never, "requestGenerateToken" as never).mockResolvedValue({
			ok: true,
			token: "session-mint-1",
			userId: null,
			json: {},
		} as never)

		const first = await service.remintAccessTokenForSigningSession(email, {
			preferGenerated: true,
		})
		expect(first).toBe("session-mint-1")
		expect(invalidateMock).toHaveBeenCalledWith(email)
		expect(persistMock).toHaveBeenCalledWith(
			expect.objectContaining({ email, token: "session-mint-1" })
		)

		invalidateMock.mockClear()
		persistMock.mockClear()
		const mintSpy = jest.spyOn(service as never, "requestGenerateToken" as never)

		const second = await service.remintAccessTokenForSigningSession(email, {
			preferGenerated: true,
		})
		expect(second).toBe("session-mint-1")
		expect(invalidateMock).not.toHaveBeenCalled()
		expect(mintSpy).toHaveBeenCalledTimes(1)
	})

	it("does not call /generate/token again after a parent 401, even with forceParentCredentials", async () => {
		loadPersistedMock.mockResolvedValue(null)
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => "{}",
		} as Response)

		const service = new DoconchainAdapterService()
		const mint = jest.spyOn(service as never, "requestGenerateToken" as never)
		mint.mockResolvedValue({
			ok: false,
			status: 401,
			raw: '{"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"}',
			json: { message: "E_UNAUTHORIZED_ACCESS: Unauthorized access" },
		} as never)

		await expect(
			service.remintAccessTokenForSigningSession(email, { preferGenerated: true })
		).rejects.toThrow(/Could not obtain DOCONCHAIN token/)

		await expect(
			service.remintAccessTokenForSigningSession(email, {
				preferGenerated: true,
				forceParentCredentials: true,
			})
		).rejects.toThrow(/retry in ~60s/)
		expect(mint).toHaveBeenCalledTimes(1)
	})

	it("falls back to parent credentials when a sub-org generate/token returns 401", async () => {
		loadPersistedMock.mockResolvedValue(null)
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => "{}",
		} as Response)
		resolveCredentialsMock.mockImplementation(
			async (_email: string, options?: { forceParent?: boolean }) => {
				if (options?.forceParent) {
					return { source: "parent", clientKey: "parent-key", clientSecret: "parent-secret" }
				}
				return { source: "sub-org", clientKey: "sub-key", clientSecret: "sub-secret" }
			}
		)

		const service = new DoconchainAdapterService()
		const mint = jest.spyOn(service as never, "requestGenerateToken" as never)
		mint
			.mockResolvedValueOnce({
				ok: false,
				status: 401,
				raw: '{"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"}',
				json: { message: "E_UNAUTHORIZED_ACCESS: Unauthorized access" },
			} as never)
			.mockResolvedValueOnce({
				ok: true,
				token: "parent-token",
				userId: null,
				json: {},
			} as never)

		const token = await service.getAccessToken(email, { preferGenerated: true, allowMock: false })
		expect(token).toBe("parent-token")
		expect(resolveCredentialsMock).toHaveBeenCalledWith(
			email,
			expect.objectContaining({ forceParent: true })
		)
		expect(recordScopeMock).toHaveBeenCalledWith(email, "parent")
	})

	it("falls back to the firm sub-org key when the parent generate/token returns 401", async () => {
		loadPersistedMock.mockResolvedValue(null)
		fetchSpy.mockResolvedValue({
			ok: true,
			status: 200,
			text: async () => "{}",
		} as Response)
		resolveCredentialsMock.mockImplementation(
			async (_email: string, options?: { forceSubOrg?: boolean }) => {
				if (options?.forceSubOrg) {
					return {
						source: "sub-org",
						clientKey: "sub-key",
						clientSecret: "sub-secret",
						subOrganizationUuid: "dc-sub-uuid",
					}
				}
				return { source: "parent", clientKey: "parent-key", clientSecret: "parent-secret" }
			}
		)

		const service = new DoconchainAdapterService()
		const mint = jest.spyOn(service as never, "requestGenerateToken" as never)
		mint
			.mockResolvedValueOnce({
				ok: false,
				status: 401,
				raw: '{"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"}',
				json: { message: "E_UNAUTHORIZED_ACCESS: Unauthorized access" },
			} as never)
			.mockResolvedValueOnce({
				ok: true,
				token: "firm-token",
				userId: null,
				json: {},
			} as never)

		const token = await service.getAccessToken(email, { preferGenerated: true, allowMock: false })
		expect(token).toBe("firm-token")
		expect(mint).toHaveBeenCalledTimes(2)
		expect(mint).toHaveBeenLastCalledWith(
			expect.stringContaining("/api/v2/generate/token"),
			"sub-key",
			"sub-secret",
			email
		)
		expect(recordScopeMock).toHaveBeenCalledWith(email, "firm")
	})

	it("records the parent scope after a plain parent mint", async () => {
		loadPersistedMock.mockResolvedValue(null)
		const service = new DoconchainAdapterService()
		const mint = jest.spyOn(service as never, "requestGenerateToken" as never)
		mint.mockResolvedValue({ ok: true, token: "parent-token", userId: null, json: {} } as never)

		await expect(
			service.getAccessToken(email, { preferGenerated: true, allowMock: false })
		).resolves.toBe("parent-token")
		expect(recordScopeMock).toHaveBeenCalledWith(email, "parent")
	})

	it("does not record a scope for forced parent admin mints", async () => {
		loadPersistedMock.mockResolvedValue(null)
		const service = new DoconchainAdapterService()
		const mint = jest.spyOn(service as never, "requestGenerateToken" as never)
		mint.mockResolvedValue({ ok: true, token: "org-token", userId: null, json: {} } as never)

		await service.getAccessToken("qlegal@quanbyit.com", {
			preferGenerated: true,
			allowMock: false,
			forceParentCredentials: true,
		})
		expect(recordScopeMock).not.toHaveBeenCalled()
	})
})
