import { Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

import { describeDoconchainUrlForLog, DoconchainAdapterService } from "./doconchain-adapter.service"
import { resolveDoconchainApiCredentialsForEmail } from "./lib/resolve-doconchain-api-credentials"

const mockDoconchainOrgEmailFallback = jest.fn()

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_LOG_SENSITIVE: "false" as string | undefined,
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => mockDoconchainOrgEmailFallback(),
}))

jest.mock("./lib/resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
}))

const mutableEnv = env as {
	DOCONCHAIN_API_URL: string | undefined
	DOCONCHAIN_CLIENT_KEY: string | undefined
	DOCONCHAIN_CLIENT_SECRET: string | undefined
	DOCONCHAIN_LOG_SENSITIVE: string | undefined
	NODE_ENV: string
}
const resolveCredentialsMock = resolveDoconchainApiCredentialsForEmail as jest.Mock

function logSensitiveEnabled(service = new DoconchainAdapterService()): boolean {
	return service.isSensitiveLoggingEnabled()
}

describe("DoconchainAdapterService PRV-1 sensitive logging guard", () => {
	let warnSpy: jest.SpyInstance

	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
		mutableEnv.NODE_ENV = "test"
		warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
	})

	afterEach(() => {
		warnSpy.mockRestore()
	})

	it("refuses DOCONCHAIN_LOG_SENSITIVE=true in production and warns once", () => {
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		mutableEnv.NODE_ENV = "production"
		const service = new DoconchainAdapterService()

		expect(logSensitiveEnabled(service)).toBe(false)
		expect(logSensitiveEnabled(service)).toBe(false)
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith(
			"DOCONCHAIN_LOG_SENSITIVE=true is set in production; refusing to log sensitive DocOnChain values."
		)
	})

	it("allows sensitive DocOnChain logging in development when explicitly enabled", () => {
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		mutableEnv.NODE_ENV = "development"

		expect(logSensitiveEnabled()).toBe(true)
		expect(warnSpy).not.toHaveBeenCalled()
	})

	it.each(["production", "development", "test"])(
		"keeps sensitive DocOnChain logging disabled when the flag is unset in %s",
		nodeEnv => {
			mutableEnv.DOCONCHAIN_LOG_SENSITIVE = undefined
			mutableEnv.NODE_ENV = nodeEnv

			expect(logSensitiveEnabled()).toBe(false)
			expect(warnSpy).not.toHaveBeenCalled()
		}
	)

	it.each(["production", "development", "test"])(
		"keeps sensitive DocOnChain logging disabled when the flag is false in %s",
		nodeEnv => {
			mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
			mutableEnv.NODE_ENV = nodeEnv

			expect(logSensitiveEnabled()).toBe(false)
			expect(warnSpy).not.toHaveBeenCalled()
		}
	)
})

describe("describeDoconchainUrlForLog", () => {
	it("reports link shape without logging token values", () => {
		const summary = describeDoconchainUrlForLog(
			"https://stg-app.doconchain.com/project/email-document-status?token=secret&api_token=secret2&api=true&user_type=ENTERPRISE_API&signer_role=Signer&status=Deleted"
		)

		expect(summary).toEqual(
			expect.objectContaining({
				host: "stg-app.doconchain.com",
				path: "/project/email-document-status",
				isShort: false,
				hasApiTrue: true,
				hasToken: true,
				userType: "ENTERPRISE_API",
				signerRole: "Signer",
				status: "Deleted",
			})
		)
		expect(summary.url).not.toContain("secret")
		expect(summary.url).not.toContain("api_token=")
		expect(summary.url).not.toContain("token=")
	})

	it("marks DocOnChain short links as opaque links without visible token params", () => {
		const summary = describeDoconchainUrlForLog("https://link.doconchain.com/8Pcv3QJh")

		expect(summary).toEqual(
			expect.objectContaining({
				host: "link.doconchain.com",
				path: "/8Pcv3QJh",
				isShort: true,
				hasApiTrue: false,
				hasToken: false,
			})
		)
	})
})

describe("DoconchainAdapterService token credential fallback", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.DOCONCHAIN_API_URL = "https://sb-api2.doconchain.com"
		mutableEnv.DOCONCHAIN_CLIENT_KEY = "parent-key"
		mutableEnv.DOCONCHAIN_CLIENT_SECRET = "parent-secret"
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
		mutableEnv.NODE_ENV = "test"
		mockDoconchainOrgEmailFallback.mockReturnValue("org@example.com")
		resolveCredentialsMock.mockImplementation(
			async (_email: string, options?: { forceParent?: boolean }) =>
				options?.forceParent
					? {
							source: "parent",
							clientKey: "parent-key",
							clientSecret: "parent-secret",
						}
					: {
							source: "sub-org",
							clientKey: "sub-org-key",
							clientSecret: "sub-org-secret",
							subOrganizationUuid: "sub-org-uuid",
						}
		)
	})

	it("tries sub-org credentials with the configured org email when the ENP email cannot mint a token", async () => {
		const service = new DoconchainAdapterService()
		const mint = jest
			.spyOn(service as never, "mintAndCacheTokenForEmail" as never)
			.mockResolvedValueOnce({
				failure: 'enp@example.com: 400 {"message":"User not found."}',
			} as never)
			.mockResolvedValueOnce({ token: "sub-org-token" } as never)

		await expect(
			service.getAccessToken("enp@example.com", {
				allowMock: false,
				allowOrgFallback: false,
				preferGenerated: true,
			})
		).resolves.toBe("sub-org-token")

		expect(resolveCredentialsMock).toHaveBeenCalledTimes(1)
		expect(mint).toHaveBeenNthCalledWith(
			1,
			"enp@example.com",
			"https://sb-api2.doconchain.com",
			"sub-org-key",
			"sub-org-secret"
		)
		expect(mint).toHaveBeenNthCalledWith(
			2,
			"org@example.com",
			"https://sb-api2.doconchain.com",
			"sub-org-key",
			"sub-org-secret"
		)
	})

	it("tries parent credentials when both sub-org ENP and org-email token minting fail", async () => {
		const service = new DoconchainAdapterService()
		const mint = jest
			.spyOn(service as never, "mintAndCacheTokenForEmail" as never)
			.mockResolvedValueOnce({
				failure: 'enp@example.com: 400 {"message":"User not found."}',
			} as never)
			.mockResolvedValueOnce({
				failure: 'org@example.com: 400 {"message":"User not found."}',
			} as never)
			.mockResolvedValueOnce({ token: "parent-enp-token" } as never)

		await expect(
			service.getAccessToken("enp@example.com", {
				allowMock: false,
				allowOrgFallback: false,
				preferGenerated: true,
			})
		).resolves.toBe("parent-enp-token")

		expect(resolveCredentialsMock).toHaveBeenNthCalledWith(1, "enp@example.com", {
			forceParent: undefined,
		})
		expect(resolveCredentialsMock).toHaveBeenNthCalledWith(2, "enp@example.com", {
			forceParent: true,
		})
		expect(mint).toHaveBeenNthCalledWith(
			3,
			"enp@example.com",
			"https://sb-api2.doconchain.com",
			"parent-key",
			"parent-secret"
		)
	})
})
