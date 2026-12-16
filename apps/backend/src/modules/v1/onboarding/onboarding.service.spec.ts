import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"

import { scheduleHyperbotForwardForDecision } from "./hyperbot-forward-outbox"
import { syncGovernmentIdExpiryFromKyc } from "./lib/sync-government-id-expiry-from-kyc"
import { syncPlatformNameFromKyc } from "./lib/sync-platform-name-from-kyc"
import { OnboardingService } from "./onboarding.service"

jest.mock("@/config/env.config", () => ({
	env: {},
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

jest.mock("./hyperbot-forward-outbox", () => ({
	scheduleHyperbotForwardForDecision: jest.fn(),
}))

const forward = scheduleHyperbotForwardForDecision as jest.Mock
const mockExpireIdentityIfNeeded = expireIdentityIfNeeded as jest.Mock

describe("OnboardingService", () => {
	const hypervergeClient = {
		startAttempt: jest.fn(),
	}
	const integration = {
		startTraining: jest.fn(),
	}
	const kycLogs = {
		getKycLogs: jest.fn(async () => ({ status: "success" })),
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
		service = new OnboardingService(
			hypervergeClient as never,
			integration as never,
			kycLogs as never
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
		const stillEffectiveVerifiedEnp = {
			userId: "u1",
			identityStatus: "verified" as const,
			identityVerifiedAt: new Date("2026-08-01T00:00:00.000Z"),
			governmentIdValidUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
			governmentIdType: "LTO Driver's License",
			governmentIdExpiryKind: "dated" as const,
			governmentIdExpiryNoticeDismissals: [] as string[],
			governmentIdExpiryNoticeSnoozeUntil: null,
			identityLastExpiredAt: null,
			latestHypervergeTxnId: "txn-ok",
		}

		const expiredGovIdVerifiedEnp = {
			...stillEffectiveVerifiedEnp,
			governmentIdValidUntil: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
		}

		it("rejects a new attempt when the identity is already registered to another account", async () => {
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [
								{
									userId: "u1",
									identityStatus: "failed",
									identityReviewReason: "dedupe_match",
								},
							],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [undefined] }),
					}),
				})

			await expect(service.startHypervergeAttempt("u1", "onboarding")).rejects.toMatchObject({
				code: "CONFLICT",
				message: "Identity already registered",
			})
			expect(hypervergeClient.startAttempt).not.toHaveBeenCalled()
		})

		it("rejects a new attempt when only the client profile is blocked as a duplicate", async () => {
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [undefined] }),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [
								{
									userId: "u1",
									identityStatus: "failed",
									identityReviewReason: "dedupe_match",
								},
							],
						}),
					}),
				})

			await expect(service.startHypervergeAttempt("u1", "onboarding")).rejects.toMatchObject({
				code: "CONFLICT",
				message: "Identity already registered",
			})
			expect(hypervergeClient.startAttempt).not.toHaveBeenCalled()
		})

		it("still starts a new attempt when a decline is not a duplicate identity", async () => {
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [
								{
									userId: "u1",
									identityStatus: "failed",
									identityReviewReason: null,
								},
							],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [undefined] }),
					}),
				})

			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-declined",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })

			const out = await service.startHypervergeAttempt("u1", "onboarding")

			expect(hypervergeClient.startAttempt).toHaveBeenCalledWith("u1", "onboarding")
			expect(out.transactionId).toBe("tid-declined")
		})

		it("rejects a new attempt when either workspace profile is already verified", async () => {
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [stillEffectiveVerifiedEnp] }),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [{ userId: "u1", identityStatus: "unverified" }] }),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({ where: () => ({ limit: async () => [{ platformRole: "none" }] }) }),
				})

			await expect(service.startHypervergeAttempt("u1", "onboarding")).rejects.toMatchObject({
				code: "CONFLICT",
				message: "Your identity is already verified.",
			})
			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("u1")
			expect(hypervergeClient.startAttempt).not.toHaveBeenCalled()
		})

		it("allows a new attempt after expireIdentityIfNeeded downgrades an expired government ID", async () => {
			mockExpireIdentityIfNeeded.mockResolvedValueOnce(true)
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({
							limit: async () => [{ userId: "u1", identityStatus: "unverified" }],
						}),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [undefined] }),
					}),
				})

			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-renew",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })

			const out = await service.startHypervergeAttempt("u1", "onboarding")

			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("u1")
			expect(hypervergeClient.startAttempt).toHaveBeenCalledWith("u1", "onboarding")
			expect(out.transactionId).toBe("tid-renew")
		})

		it("allows a new attempt when verified identity is blocked by an expired government ID", async () => {
			mockDb.select
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [expiredGovIdVerifiedEnp] }),
					}),
				})
				.mockReturnValueOnce({
					from: () => ({
						where: () => ({ limit: async () => [undefined] }),
					}),
				})

			hypervergeClient.startAttempt.mockResolvedValueOnce({
				transactionId: "tid-blocked-gov",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
			mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })

			const out = await service.startHypervergeAttempt("u1", "onboarding")

			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("u1")
			expect(hypervergeClient.startAttempt).toHaveBeenCalledWith("u1", "onboarding")
			expect(out.transactionId).toBe("tid-blocked-gov")
		})

		it("starts ENP identity KYC without requiring Qredits and returns SDK info", async () => {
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
			expect(out).toEqual({
				transactionId: "tid-1",
				sdkToken: "sdk-token",
				appId: "app-id",
				workflowId: "wf-id",
				sdkVersion: "1.2.3",
			})
		})

		it("starts client identity KYC without requiring Qredits", async () => {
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

			const out = await service.startHypervergeAttempt("u1", "onboarding")
			expect(out.transactionId).toBe("tid-client")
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
		})

		describe("while a submitted KYC awaits HyperVerge's decision", () => {
			const pendingEnp = {
				userId: "u1",
				identityStatus: "pending",
				latestHypervergeTxnId: "hv-row-1",
			}

			function mockPendingProfileWithTxn(txn: { status: string; rawResponseJson?: unknown }) {
				mockDb.select
					.mockReturnValueOnce({
						from: () => ({ where: () => ({ limit: async () => [pendingEnp] }) }),
					})
					.mockReturnValueOnce({
						from: () => ({ where: () => ({ limit: async () => [undefined] }) }),
					})
					.mockReturnValueOnce({
						from: () => ({
							where: () => ({ limit: async () => [{ rawResponseJson: {}, ...txn }] }),
						}),
					})
			}

			function mockStartSucceeds() {
				hypervergeClient.startAttempt.mockResolvedValueOnce({
					transactionId: "tid-2",
					sdkToken: "sdk-token",
					appId: "app-id",
					workflowId: "wf-id",
					sdkVersion: "1.2.3",
				})
				mockDb.insert.mockReturnValueOnce({ values: jest.fn(async () => undefined) })
			}

			it.each(["needs_review", "success"])(
				"rejects a new onboarding attempt while the latest txn is %s",
				async status => {
					mockPendingProfileWithTxn({ status })

					await expect(service.startHypervergeAttempt("u1", "onboarding")).rejects.toMatchObject({
						code: "CONFLICT",
					})
					expect(hypervergeClient.startAttempt).not.toHaveBeenCalled()
				}
			)

			it("allows a new attempt when HyperVerge no longer knows the pending txn", async () => {
				mockPendingProfileWithTxn({
					status: "needs_review",
					rawResponseJson: { lastReconcileSkip: "transaction_not_found" },
				})
				mockStartSucceeds()

				const out = await service.startHypervergeAttempt("u1", "onboarding")
				expect(out.transactionId).toBe("tid-2")
			})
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

		it("holds SDK success as pending for the webhook and stores Results once", async () => {
			const profileSets: unknown[] = []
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
					update: () => ({
						set: (patch: unknown) => {
							profileSets.push(patch)
							return { where: async () => undefined }
						},
					}),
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
			expect(profileSets[1]).toMatchObject({ identityStatus: "pending" })
			expect(syncGovernmentIdExpiryFromKyc).not.toHaveBeenCalled()
			expect(syncPlatformNameFromKyc).not.toHaveBeenCalled()
			expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
			expect(kycLogs.getKycLogs).toHaveBeenCalledWith("tid-1")
		})

		it("keeps a needs_review callback pending for HyperVerge's reviewer", async () => {
			const profileSets: unknown[] = []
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
					update: () => ({
						set: (patch: unknown) => {
							profileSets.push(patch)
							return { where: async () => undefined }
						},
					}),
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
							from: () => ({ where: () => ({ limit: async () => [undefined] }) }),
						}),
					insert: () => ({ values: async () => undefined }),
				}
				await fn(tx)
			})

			const out = await service.syncHypervergeSdkCallback("u1", {
				transactionId: "tid-1",
				status: "needs_review",
			})
			await flushMicrotasks()

			expect(out).toEqual({ ok: true })
			expect(profileSets[1]).toMatchObject({ identityStatus: "pending" })
			expect(profileSets[1]).not.toHaveProperty("identityReviewReason", "dedupe_match")
			expect(syncGovernmentIdExpiryFromKyc).not.toHaveBeenCalled()
		})

		describe("Hyper Bot forward", () => {
			function mockCallbackTxn(row: Record<string, unknown>) {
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
									...row,
								},
							],
						}),
					}),
				})
				mockDb.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
					await fn({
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
								from: () => ({ where: () => ({ limit: async () => [undefined] }) }),
							}),
						insert: () => ({ values: async () => undefined }),
					})
				})
			}

			it("forwards HyperVerge's decline once the SDK callback records it", async () => {
				mockCallbackTxn({})
				kycLogs.getKycLogs.mockResolvedValueOnce({
					status: "success",
					result: { applicationStatus: "auto_declined" },
				} as never)

				await service.syncHypervergeSdkCallback("u1", {
					transactionId: "tid-1",
					status: "auto_declined",
				})
				await flushMicrotasks()

				expect(forward).toHaveBeenCalledTimes(1)
				expect(forward).toHaveBeenCalledWith(
					{ transactionId: "tid-1", applicationStatus: "auto_declined", status: "auto_declined" },
					"auto_declined",
					"sdk_callback"
				)
			})

			it("forwards HyperVerge's status, not the one the browser reported", async () => {
				mockCallbackTxn({})
				kycLogs.getKycLogs.mockResolvedValueOnce({
					status: "success",
					result: { applicationStatus: "kyc_in_progress" },
				} as never)

				await service.syncHypervergeSdkCallback("u1", {
					transactionId: "tid-1",
					status: "auto_approved",
				})
				await flushMicrotasks()

				expect(forward).toHaveBeenCalledWith(
					{
						transactionId: "tid-1",
						applicationStatus: "kyc_in_progress",
						status: "kyc_in_progress",
					},
					"kyc_in_progress",
					"sdk_callback"
				)
			})

			it("forwards an applicant cancel under its own label, user_cancelled", async () => {
				mockCallbackTxn({})
				kycLogs.getKycLogs.mockResolvedValueOnce({
					status: "success",
					result: { applicationStatus: "user_cancelled" },
				} as never)

				await service.syncHypervergeSdkCallback("u1", {
					transactionId: "tid-1",
					status: "user_cancelled",
				})
				await flushMicrotasks()

				expect(forward).toHaveBeenCalledWith(
					{ transactionId: "tid-1", applicationStatus: "user_cancelled", status: "user_cancelled" },
					"user_cancelled",
					"sdk_callback"
				)
			})

			it("does not forward a repeated callback for a status already recorded", async () => {
				mockCallbackTxn({ status: "fail", sdkCallbackAt: new Date("2026-12-14T17:53:31Z") })

				await service.syncHypervergeSdkCallback("u1", {
					transactionId: "tid-1",
					status: "auto_declined",
				})
				await flushMicrotasks()

				expect(mockDb.transaction).not.toHaveBeenCalled()
				expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
				expect(forward).not.toHaveBeenCalled()
			})

			it("does not forward when the Results read fails", async () => {
				mockCallbackTxn({})
				kycLogs.getKycLogs.mockRejectedValueOnce(new Error("HV_LOGS_HTTP") as never)

				await service.syncHypervergeSdkCallback("u1", {
					transactionId: "tid-1",
					status: "auto_declined",
				})
				await flushMicrotasks()

				expect(forward).not.toHaveBeenCalled()
			})
		})

		it("does not run KYC success side effects when identity verification fails", async () => {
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
			expect(syncPlatformNameFromKyc).not.toHaveBeenCalled()
		})
	})
})
