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
	syncGovernmentIdExpiryFromKyc: jest.fn(async () => ({ saved: false, expiryYmd: null })),
}))

jest.mock("./lib/sync-platform-name-from-kyc", () => ({
	syncPlatformNameFromKyc: jest.fn(async () => ({ saved: false, displayName: null })),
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
	users: { id: "users.id", platformRole: "users.platformRole" },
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
	expireEnpIdentityIfNeeded: jest.fn(async () => {}),
	expireClientIdentityIfNeeded: jest.fn(async () => {}),
	expireIdentityIfGovernmentIdExpired: jest.fn(async () => {}),
}))

describe("OnboardingService", () => {
	const hypervergeClient = {
		startAttempt: jest.fn(),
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
			lmsSync as never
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

	describe("startHypervergeAttempt", () => {
		it("gates ENP identity KYC on token balance and returns SDK info", async () => {
			// users.platformRole, complete enpProfiles, no clientProfiles
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ platformRole: "none" }],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								firstName: "Notary",
								lastName: "Public",
								phoneE164: "+639171234567",
								courseCompletedAt: new Date("2026-01-01"),
								certificateStatus: "approved",
							},
						],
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
					rawResponseJson: expect.objectContaining({ identityKycTarget: "enp" }),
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
						limit: async () => [{ platformRole: "none" }],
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

		it("does not gate dual-profile users still on the client app role", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ platformRole: "none" }],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								userId: "u1",
								firstName: "",
								lastName: "",
								phoneE164: null,
								courseCompletedAt: null,
								certificateStatus: "none",
							},
						],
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
				transactionId: "tid-dual",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			const valuesFn = jest.fn(async () => undefined)
			mockDb.insert.mockReturnValueOnce({ values: valuesFn })

			await service.startHypervergeAttempt("u1", "onboarding")

			expect((service as any).tokens.assertMinimumAvailableTokens).not.toHaveBeenCalled()
			expect(valuesFn).toHaveBeenCalledWith(
				expect.objectContaining({
					rawResponseJson: expect.objectContaining({ identityKycTarget: "client" }),
				})
			)
		})
	})

	describe("syncHypervergeSdkCallback", () => {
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
								rawResponseJson: {
									workflowKind: "onboarding",
									identityKycTarget: "enp",
								},
							},
						],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ platformRole: "none" }],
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
								rawResponseJson: {
									workflowKind: "onboarding",
									identityKycTarget: "enp",
								},
							},
						],
					}),
				}),
			})
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ platformRole: "none" }],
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
