import { syncPlatformNameFromKyc } from "./lib/sync-platform-name-from-kyc"
import { OnboardingService } from "./onboarding.service"

jest.mock("@/config/env.config", () => ({
	env: { KYC_VERIFICATION_VALIDITY_DAYS: 365 },
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	__esModule: true,
	HypervergeKycLogsService: class HypervergeKycLogsService {},
}))

jest.mock("./lib/sync-government-id-expiry-from-kyc", () => ({
	syncGovernmentIdExpiryFromKyc: jest.fn(async () => ({
		saved: false,
		expiryYmd: null,
		typeLabel: null,
		expiryKind: "unknown" as const,
	})),
}))

jest.mock("./lib/sync-platform-name-from-kyc", () => ({
	syncPlatformNameFromKyc: jest.fn(async () => ({ saved: false, displayName: null })),
}))

jest.mock("./lib/sync-kyc-artifacts-from-hyperverge", () => ({
	syncKycArtifactsFromHyperverge: jest.fn(async () => ({ synced: false })),
}))

jest.mock("@/modules/v1/files/files.service", () => ({
	__esModule: true,
	FilesService: class FilesService {},
}))

jest.mock("./lib/apply-stale-identity-from-hyperverge", () => ({
	applyStaleIdentityFromHypervergeOutcome: jest.fn(async () => false),
}))

jest.mock("@orpc/server", () => ({
	__esModule: true,
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? code)
			this.code = code
		}
	},
}))

/** Avoid loading TokensService → WalletService → @repo/contracts (ESM @orpc/contract breaks Jest). */
jest.mock("@/modules/v1/tokens/tokens.service", () => ({
	__esModule: true,
	TokensService: class TokensService {},
}))

jest.mock("@repo/db/schema", () => ({
	__esModule: true,
	auditEvents: {},
	users: { id: "users.id" },
	clientProfiles: { userId: "clientProfiles.userId" },
	enpProfiles: { userId: "enpProfiles.userId" },
	hypervergeTransactions: { id: "hypervergeTransactions.id", hvTransactionId: "hvTransactionId" },
}))

jest.mock("@/modules/v1/integration/integration.service", () => ({
	__esModule: true,
	IntegrationService: class IntegrationService {},
}))

jest.mock("@/services/hyperverge/hyperverge.client", () => ({
	__esModule: true,
	HypervergeClient: class HypervergeClient {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed", () => ({
	expireIdentityIfNeeded: jest.fn(async () => false),
}))

describe("OnboardingService", () => {
	const hypervergeClient = {
		startAttempt: jest.fn(),
		isConfigured: jest.fn(() => true),
	}
	const integration = {
		startTraining: jest.fn(),
	}

	let service: OnboardingService
	let mockDb: {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
		transaction: jest.Mock
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb = require("@/common/database/database.client").db
		mockDb.select.mockReset()
		mockDb.insert.mockReset()
		mockDb.update.mockReset()
		mockDb.transaction.mockReset()
		const tokens = {
			assertMinimumAvailableTokens: jest.fn(async () => undefined),
			chargeKycToken: jest.fn(async () => ({ charged: true, availableTokens: 0, tokenDebt: 0 })),
		}
		const lmsSync = {
			syncEnpProfileToQlearn: jest.fn(async () => undefined),
		}
		service = new OnboardingService(
			hypervergeClient as never,
			integration as never,
			{} as never,
			tokens as never,
			lmsSync as never,
			{} as never
		)
	})

	describe("submitStep", () => {
		it("rejects invalid step keys", async () => {
			;(service as any).getProgress = jest.fn(async () => ({
				currentStep: "profile",
				completedSteps: [],
				isComplete: false,
			}))

			await expect(service.submitStep("u1", "not-a-real-step", {})).rejects.toMatchObject({
				code: "BAD_REQUEST",
			})
		})

		it("rejects when submitting a step that is not the current step", async () => {
			;(service as any).getProgress = jest.fn(async () => ({
				currentStep: "client_profile",
				completedSteps: [],
				isComplete: false,
			}))

			await expect(service.submitStep("u1", "profile", {})).rejects.toMatchObject({
				code: "BAD_REQUEST",
			})
		})
	})

	describe("hypervergeCapabilities", () => {
		it("answers without starting a transaction", () => {
			hypervergeClient.isConfigured.mockReturnValue(false)

			expect(service.hypervergeCapabilities()).toEqual({ configured: false })
			// The reason this endpoint exists. `startHypervergeAttempt` already reveals the
			// same fact, by returning a null sdkToken — but it files a transaction row to do
			// it, so a client asking merely to decide what to draw would file one per screen
			// view.
			expect(hypervergeClient.startAttempt).not.toHaveBeenCalled()
			expect(mockDb.insert).not.toHaveBeenCalled()
		})

		it("reports configured when the client holds credentials", () => {
			hypervergeClient.isConfigured.mockReturnValue(true)

			expect(service.hypervergeCapabilities()).toEqual({ configured: true })
		})
	})

	describe("startHypervergeAttempt", () => {
		it("gates ENP identity KYC on token balance and returns SDK info", async () => {
			// First two selects: enpProfiles, clientProfiles — treat as “ENP exists”.
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ userId: "u1" }],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [undefined],
					}),
				}),
			})

			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-1",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})

			const valuesFn = jest.fn(async () => undefined)
			mockDb.insert.mockReturnValueOnce({ values: valuesFn })

			const out = await service.startHypervergeAttempt("u1", "onboarding")

			expect(hypervergeClient.startAttempt).toHaveBeenCalledWith("u1", "onboarding")
			expect(mockDb.insert).toHaveBeenCalledTimes(1)
			expect(valuesFn).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: "u1",
					hvTransactionId: "tid-1",
					status: "started",
				})
			)
			expect((service as any).tokens.assertMinimumAvailableTokens).toHaveBeenCalledWith("u1", 1)
			expect((service as any).tokens.chargeKycToken).not.toHaveBeenCalled()
			expect(out).toEqual({
				transactionId: "tid-1",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
		})

		it("does not gate client identity KYC on token balance", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [undefined],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ userId: "u1" }],
					}),
				}),
			})

			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-client",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })

			await service.startHypervergeAttempt("u1", "onboarding")

			expect((service as any).tokens.assertMinimumAvailableTokens).not.toHaveBeenCalled()
		})

		it("creates a client profile when none exists so verification can start", async () => {
			// enp missing, client missing, then users lookup, then created client reload
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [{ id: "u1", name: "Clarence Vega", deletedAt: null }],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [{ userId: "u1", firstName: "Clarence", lastName: "Vega" }],
						}),
					}),
				})

			const clientInsert = jest.fn(async () => undefined)
			mockDb.insert.mockReturnValueOnce({ values: clientInsert })
			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-new",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })

			const out = await service.startHypervergeAttempt("u1", "onboarding")

			expect(clientInsert).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: "u1",
					firstName: "Clarence",
					lastName: "Vega",
				})
			)
			expect(hypervergeClient.startAttempt).toHaveBeenCalledWith("u1", "onboarding")
			expect(out.transactionId).toBe("tid-new")
			expect((service as any).tokens.assertMinimumAvailableTokens).not.toHaveBeenCalled()
		})
	})

	describe("syncHypervergeSdkCallback", () => {
		const flushMicrotasks = () => new Promise<void>(resolve => setTimeout(resolve, 0))

		function mockProfileSelects() {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ userId: "u1", subOrgId: "org-1" }],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [undefined],
					}),
				}),
			})
		}

		it("charges 1 KYC token when ENP identity verification succeeds", async () => {
			mockProfileSelects()
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								id: "hv-row-1",
								userId: "u1",
								hvTransactionId: "tid-1",
								status: "started",
								sdkCallbackAt: null,
								webhookReceivedAt: null,
								rawResponseJson: { workflowKind: "onboarding" },
							},
						],
					}),
				}),
			})
			mockDb.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
				const tx = {
					update: () => ({ set: () => ({ where: async () => undefined }) }),
					select: jest
						.fn()
						.mockReturnValueOnce({
							from: () => ({
								where: () => ({
									limit: async () => [
										{
											userId: "u1",
											subOrgId: "org-1",
											identityStatus: "unverified",
											identityVerifiedAt: null,
											retakeCount: 0,
										},
									],
								}),
							}),
						})
						.mockReturnValueOnce({
							from: () => ({
								where: () => ({
									limit: async () => [undefined],
								}),
							}),
						}),
					insert: () => ({ values: async () => undefined }),
				}
				await fn(tx)
			})

			const out = await service.syncHypervergeSdkCallback("u1", {
				transactionId: "tid-1",
				status: "success",
			})
			await flushMicrotasks()

			expect(out).toEqual({ ok: true })
			expect((service as any).tokens.chargeKycToken).toHaveBeenCalledWith({
				userId: "u1",
				hypervergeTransactionId: "hv-row-1",
			})
			expect(syncPlatformNameFromKyc).toHaveBeenCalledWith(expect.anything(), "u1", "tid-1")
		})

		it("does not charge when identity verification fails", async () => {
			mockProfileSelects()
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								id: "hv-row-1",
								userId: "u1",
								hvTransactionId: "tid-1",
								status: "started",
								sdkCallbackAt: null,
								webhookReceivedAt: null,
								rawResponseJson: { workflowKind: "onboarding" },
							},
						],
					}),
				}),
			})
			mockDb.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
				const tx = {
					update: () => ({ set: () => ({ where: async () => undefined }) }),
					select: jest
						.fn()
						.mockReturnValueOnce({
							from: () => ({
								where: () => ({
									limit: async () => [
										{
											userId: "u1",
											subOrgId: "org-1",
											identityStatus: "unverified",
											identityVerifiedAt: null,
											retakeCount: 0,
										},
									],
								}),
							}),
						})
						.mockReturnValueOnce({
							from: () => ({
								where: () => ({
									limit: async () => [undefined],
								}),
							}),
						}),
					insert: () => ({ values: async () => undefined }),
				}
				await fn(tx)
			})

			const out = await service.syncHypervergeSdkCallback("u1", {
				transactionId: "tid-1",
				status: "fail",
			})

			expect(out).toEqual({ ok: true })
			expect((service as any).tokens.chargeKycToken).not.toHaveBeenCalled()
			expect(syncPlatformNameFromKyc).not.toHaveBeenCalled()
		})
	})
})
