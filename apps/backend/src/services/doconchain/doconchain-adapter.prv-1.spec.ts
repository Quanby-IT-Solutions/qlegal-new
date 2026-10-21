import { Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

import { describeDoconchainUrlForLog, DoconchainAdapterService } from "./doconchain-adapter.service"
import {
	resolveDoconchainApiCredentialsForEmail,
	resolveDoconchainApiCredentialsForSubOrganization,
} from "./lib/resolve-doconchain-api-credentials"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_LOG_SENSITIVE: "false" as string | undefined,
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "org@example.com",
}))

jest.mock("./lib/resolve-doconchain-api-credentials", () => ({
	resolveDoconchainApiCredentialsForEmail: jest.fn(),
	resolveDoconchainApiCredentialsForSubOrganization: jest.fn(),
}))

const mutableEnv = env as {
	DOCONCHAIN_API_URL: string | undefined
	DOCONCHAIN_CLIENT_KEY: string | undefined
	DOCONCHAIN_CLIENT_SECRET: string | undefined
	DOCONCHAIN_LOG_SENSITIVE: string | undefined
	NODE_ENV: string
}
const resolveCredentialsMock = resolveDoconchainApiCredentialsForEmail as jest.Mock
const resolveSubOrgCredentialsMock = resolveDoconchainApiCredentialsForSubOrganization as jest.Mock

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

describe("DoconchainAdapterService token credential selection", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.DOCONCHAIN_API_URL = "https://sb-api2.doconchain.com"
		mutableEnv.DOCONCHAIN_CLIENT_KEY = "parent-key"
		mutableEnv.DOCONCHAIN_CLIENT_SECRET = "parent-secret"
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
		mutableEnv.NODE_ENV = "test"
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

	it("does not retry sub-org ENP token minting with parent credentials", async () => {
		const service = new DoconchainAdapterService()
		const mint = jest
			.spyOn(service as never, "mintAndCacheTokenForEmail" as never)
			.mockResolvedValueOnce({
				failure: 'enp@example.com: 400 {"message":"User not found."}',
			} as never)

		await expect(
			service.getAccessToken("enp@example.com", {
				allowMock: false,
				allowOrgFallback: false,
				preferGenerated: true,
			})
		).rejects.toThrow(
			'Could not obtain DOCONCHAIN token for configured emails. Last failure: enp@example.com: 400 {"message":"User not found."}'
		)

		expect(resolveCredentialsMock).toHaveBeenCalledTimes(1)
		expect(resolveCredentialsMock).toHaveBeenCalledWith("enp@example.com", {
			forceParent: undefined,
		})
		expect(mint).toHaveBeenCalledTimes(1)
		expect(mint).toHaveBeenCalledWith(
			"enp@example.com",
			"https://sb-api2.doconchain.com",
			"sub-org-key",
			"sub-org-secret"
		)
	})
})

/** Parent-member lookup hits DocOnChain. These tests stub it so join stays offline. */
function stubOfflineParentMemberLookup(service: DoconchainAdapterService) {
	jest
		.spyOn(
			service as unknown as {
				withParentOrgAuthRetry: (
					operation: (token: string) => Promise<unknown>
				) => Promise<unknown>
			},
			"withParentOrgAuthRetry"
		)
		.mockImplementation(async (operation: (token: string) => Promise<unknown>) =>
			operation("parent-token")
		)
	jest.spyOn(service as never, "findParentOrganizationMemberId" as never).mockResolvedValue({
		memberId: null,
		scannedWholeRoster: false,
	} as never)
}

describe("DoconchainAdapterService sub-org member join", () => {
	it("does not fall back to DocOnChain auto-join when direct sub-org add fails", async () => {
		const service = new DoconchainAdapterService()
		stubOfflineParentMemberLookup(service)
		jest.spyOn(service as never, "resolveLiveSubOrganization" as never).mockResolvedValue({
			id: "173",
			uuid: "sub-org-uuid",
			name: "Testing 1",
			type: "Department",
		} as never)
		jest.spyOn(service, "fetchSubOrganizationMembers").mockResolvedValue([])
		jest
			.spyOn(
				service as unknown as {
					withSubOrgAuthRetry: (
						subOrganizationUuid: string,
						doconchainOrganizationId: string,
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withSubOrgAuthRetry"
			)
			.mockImplementation(
				async (
					_subOrganizationUuid: string,
					_doconchainOrganizationId: string,
					operation: (token: string) => Promise<unknown>
				) => operation("target-sub-org-token")
			)
		jest
			.spyOn(service as never, "addMemberToDoconchainSubOrganizationWithToken" as never)
			.mockRejectedValue(new Error("DC add sub-org member failed (400): invalid payload") as never)
		const collectMemberIdsForMove = jest
			.spyOn(service as never, "collectMemberIdsForMove" as never)
			.mockResolvedValue({ ids: [], foundInRoster: false } as never)
		const getAccessToken = jest.spyOn(service, "getAccessToken")
		const autoJoin = jest.spyOn(service, "autoJoinMemberInOrganization")

		await expect(
			service.joinMemberToDoconchainSubOrganization({
				email: "enp@example.com",
				firstName: "ENP",
				lastName: "User",
				role: "Member",
				doconchainOrganizationId: "173",
				subOrganizationUuid: "sub-org-uuid",
			})
		).rejects.toThrow("DC add sub-org member failed (400): invalid payload")

		expect(autoJoin).not.toHaveBeenCalled()
		expect(collectMemberIdsForMove).not.toHaveBeenCalled()
		expect(getAccessToken).not.toHaveBeenCalledWith(
			"enp@example.com",
			expect.objectContaining({ preferGenerated: true })
		)
	})

	it("mints the join token from the target sub-org credentials", async () => {
		const service = new DoconchainAdapterService()
		stubOfflineParentMemberLookup(service)
		jest.spyOn(service as never, "resolveLiveSubOrganization" as never).mockResolvedValue({
			id: "173",
			uuid: "sub-org-uuid",
			name: "Testing 1",
			type: "Department",
		} as never)
		jest.spyOn(service, "fetchSubOrganizationMembers").mockResolvedValue([])
		resolveSubOrgCredentialsMock.mockResolvedValue({
			source: "sub-org",
			clientKey: "target-sub-org-key",
			clientSecret: "target-sub-org-secret",
			subOrganizationUuid: "sub-org-uuid",
		})
		const mint = jest
			.spyOn(service as never, "mintAndCacheTokenForEmail" as never)
			.mockResolvedValue({ token: "target-sub-org-token" } as never)
		const add = jest
			.spyOn(service as never, "addMemberToDoconchainSubOrganizationWithToken" as never)
			.mockResolvedValue({ added: true, alreadyExists: false } as never)

		await service.joinMemberToDoconchainSubOrganization({
			email: "enp@example.com",
			firstName: "ENP",
			lastName: "User",
			role: "Member",
			doconchainOrganizationId: "173",
			subOrganizationUuid: "sub-org-uuid",
		})

		expect(resolveSubOrgCredentialsMock).toHaveBeenCalledWith("sub-org-uuid", "173")
		expect(mint).toHaveBeenCalledWith(
			"org@example.com",
			"https://sb-api2.doconchain.com",
			"target-sub-org-key",
			"target-sub-org-secret"
		)
		expect(add).toHaveBeenCalledWith(
			"target-sub-org-token",
			expect.objectContaining({
				email: "enp@example.com",
				numericOrganizationId: "173",
				subOrganizationUuid: "sub-org-uuid",
			})
		)
	})

	it("moves an existing parent organization member when DocOnChain rejects duplicate email adds", async () => {
		const service = new DoconchainAdapterService()
		stubOfflineParentMemberLookup(service)
		jest.spyOn(service as never, "resolveLiveSubOrganization" as never).mockResolvedValue({
			id: "173",
			uuid: "sub-org-uuid",
			name: "Testing 1",
			type: "Department",
		} as never)
		jest.spyOn(service, "fetchSubOrganizationMembers").mockResolvedValue([])
		jest
			.spyOn(
				service as unknown as {
					withSubOrgAuthRetry: (
						subOrganizationUuid: string,
						doconchainOrganizationId: string,
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withSubOrgAuthRetry"
			)
			.mockImplementation(
				async (
					_subOrganizationUuid: string,
					_doconchainOrganizationId: string,
					operation: (token: string) => Promise<unknown>
				) => operation("target-sub-org-token")
			)
		jest
			.spyOn(
				service as unknown as {
					withParentOrgAuthRetry: (
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withParentOrgAuthRetry"
			)
			.mockImplementation(async (operation: (token: string) => Promise<unknown>) =>
				operation("parent-token")
			)
		jest
			.spyOn(service as never, "addMemberToDoconchainSubOrganizationWithToken" as never)
			.mockRejectedValue(
				new Error(
					'DC add sub-org member failed (400): {"message":"You cannot add an email that already exist in your or another organization."}'
				) as never
			)
		jest
			.spyOn(service as never, "findOrganizationMemberRowByEmailWithRetry" as never)
			.mockResolvedValue({
				id: 304,
				email: "07106127@dwc-legazpi.edu",
			} as never)
		const move = jest
			.spyOn(service as never, "moveOrganizationMemberWithToken" as never)
			.mockResolvedValue({
				id: "304",
				organizationId: null,
				role: null,
				email: null,
				name: null,
				status: null,
			} as never)
		const getAccessToken = jest.spyOn(service, "getAccessToken")
		const autoJoin = jest.spyOn(service, "autoJoinMemberInOrganization")

		await service.joinMemberToDoconchainSubOrganization({
			email: "07106127@dwc-legazpi.edu",
			firstName: "Vencent",
			lastName: "Delute",
			role: "Member",
			doconchainOrganizationId: "173",
			subOrganizationUuid: "sub-org-uuid",
		})

		expect(move).toHaveBeenCalledWith("parent-token", {
			memberId: "304",
			organizationId: "173",
			role: "Member",
		})
		expect(autoJoin).not.toHaveBeenCalled()
		expect(getAccessToken).not.toHaveBeenCalledWith(
			"07106127@dwc-legazpi.edu",
			expect.objectContaining({ preferGenerated: true })
		)
	})

	it("resolves movable member id via member token when parent roster cannot list another-org email", async () => {
		const service = new DoconchainAdapterService()
		stubOfflineParentMemberLookup(service)
		jest.spyOn(service as never, "resolveLiveSubOrganization" as never).mockResolvedValue({
			id: "173",
			uuid: "sub-org-uuid",
			name: "Testing 1",
			type: "Department",
		} as never)
		jest.spyOn(service, "fetchSubOrganizationMembers").mockResolvedValue([])
		jest
			.spyOn(
				service as unknown as {
					withSubOrgAuthRetry: (
						subOrganizationUuid: string,
						doconchainOrganizationId: string,
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withSubOrgAuthRetry"
			)
			.mockImplementation(
				async (
					_subOrganizationUuid: string,
					_doconchainOrganizationId: string,
					operation: (token: string) => Promise<unknown>
				) => operation("target-sub-org-token")
			)
		jest
			.spyOn(
				service as unknown as {
					withParentOrgAuthRetry: (
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withParentOrgAuthRetry"
			)
			.mockImplementation(async (operation: (token: string) => Promise<unknown>) =>
				operation("parent-token")
			)
		jest
			.spyOn(service as never, "addMemberToDoconchainSubOrganizationWithToken" as never)
			.mockRejectedValue(
				new Error(
					'DC add sub-org member failed (400): {"message":"You cannot add an email that already exist in your or another organization."}'
				) as never
			)
		jest
			.spyOn(service as never, "findOrganizationMemberRowByEmailWithRetry" as never)
			.mockResolvedValue(null as never)
		jest.spyOn(service, "getAccessToken").mockResolvedValue("member-token")
		jest
			.spyOn(service as never, "fetchOrganizationMemberRowsWithToken" as never)
			.mockResolvedValue([
				{
					id: 512,
					email: "vega.clarence.09@gmail.com",
					organization_id: 99,
				},
			] as never)
		const move = jest
			.spyOn(service as never, "moveOrganizationMemberWithToken" as never)
			.mockResolvedValue({
				id: "512",
				organizationId: "173",
				role: "Member",
				email: "vega.clarence.09@gmail.com",
				name: null,
				status: null,
			} as never)

		await service.joinMemberToDoconchainSubOrganization({
			email: "vega.clarence.09@gmail.com",
			firstName: "Clarence",
			lastName: "Vega",
			role: "Member",
			doconchainOrganizationId: "173",
			subOrganizationUuid: "sub-org-uuid",
		})

		expect(move).toHaveBeenCalledWith("parent-token", {
			memberId: "512",
			organizationId: "173",
			role: "Member",
		})
	})

	it("moves a known parent auto-join member id into the target sub-org without POST add", async () => {
		const service = new DoconchainAdapterService()
		stubOfflineParentMemberLookup(service)
		jest.spyOn(service as never, "resolveLiveSubOrganization" as never).mockResolvedValue({
			id: "193",
			uuid: "ce5bfeab-10d7-48a7-947a-a4ea61049431",
			name: "Clarence Vega",
			type: "Department",
		} as never)
		jest.spyOn(service, "fetchSubOrganizationMembers").mockResolvedValue([])
		jest
			.spyOn(
				service as unknown as {
					withParentOrgAuthRetry: (
						operation: (token: string) => Promise<unknown>
					) => Promise<unknown>
				},
				"withParentOrgAuthRetry"
			)
			.mockImplementation(async (operation: (token: string) => Promise<unknown>) =>
				operation("parent-token")
			)
		const add = jest.spyOn(
			service as never,
			"addMemberToDoconchainSubOrganizationWithToken" as never
		)
		const move = jest
			.spyOn(service as never, "moveOrganizationMemberWithToken" as never)
			.mockResolvedValue({
				id: "881",
				organizationId: "193",
				role: "Member",
				email: "vega.clarence.09@gmail.com",
				name: null,
				status: null,
			} as never)

		await service.joinMemberToDoconchainSubOrganization({
			email: "vega.clarence.09@gmail.com",
			firstName: "Clarence",
			lastName: "Vega",
			role: "Member",
			doconchainOrganizationId: "193",
			subOrganizationUuid: "ce5bfeab-10d7-48a7-947a-a4ea61049431",
			knownMemberId: "881",
		})

		expect(move).toHaveBeenCalledWith("parent-token", {
			memberId: "881",
			organizationId: "193",
			role: "Member",
		})
		expect(add).not.toHaveBeenCalled()
	})
})
