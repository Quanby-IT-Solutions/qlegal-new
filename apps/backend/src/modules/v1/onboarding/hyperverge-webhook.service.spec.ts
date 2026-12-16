import { NotFoundException } from "@nestjs/common"

import {
	enqueueHyperbotForward,
	scheduleHyperbotForwardForDecision,
} from "./hyperbot-forward-outbox"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { applyDedupeOutcomeFromKyc } from "./lib/apply-dedupe-outcome-from-kyc"
import { beginKycNameReview, settleKycNameCapture } from "./lib/kyc-name-review"
import { promoteIdentityAfterDedupe } from "./lib/promote-identity-after-dedupe"
import { syncGovernmentIdExpiryFromKyc } from "./lib/sync-government-id-expiry-from-kyc"
import { syncPlatformNameFromKyc } from "./lib/sync-platform-name-from-kyc"

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn(), transaction: jest.fn() },
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs-retry", () => ({
	HYPERVERGE_LOGS_AFTER_WEBHOOK_DELAY_MS: 5000,
	sleepMs: jest.fn(async () => undefined),
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	__esModule: true,
	HypervergeKycLogsService: class HypervergeKycLogsService {},
}))

jest.mock("@/services/hyperverge/hyperverge-liveness.service", () => ({
	__esModule: true,
	HypervergeLivenessService: class HypervergeLivenessService {},
}))

jest.mock("@/services/lms/lms-sync.service", () => ({
	__esModule: true,
	LmsSyncService: class LmsSyncService {},
}))

jest.mock("@/modules/v1/events/events.service", () => ({
	__esModule: true,
	EventsService: class EventsService {},
}))

jest.mock("@/modules/v1/files/files.service", () => ({
	__esModule: true,
	FilesService: class FilesService {},
}))

jest.mock("./lib/apply-dedupe-outcome-from-kyc", () => {
	const actual = jest.requireActual("./lib/apply-dedupe-outcome-from-kyc")
	return {
		applyDedupeOutcomeFromKyc: jest.fn(),
		dedupeReviewDecisionFromTxnRaw: actual.dedupeReviewDecisionFromTxnRaw,
		dedupeRejectedByBlocklist: actual.dedupeRejectedByBlocklist,
		dedupeMatchedUidFromTxnRaw: actual.dedupeMatchedUidFromTxnRaw,
	}
})

jest.mock("./lib/apply-stale-identity-from-hyperverge", () => ({
	applyStaleIdentityFromHypervergeOutcome: jest.fn(async () => false),
}))

jest.mock("./lib/promote-identity-after-dedupe", () => ({
	promoteIdentityAfterDedupe: jest.fn(async () => ({
		promoted: true,
		firstVerification: false,
	})),
}))

jest.mock("./lib/kyc-name-review", () => {
	const actual = jest.requireActual("./lib/kyc-name-review")
	return {
		beginKycNameReview: jest.fn(async () => undefined),
		settleKycNameCapture: jest.fn(async () => undefined),
		isFirstIdentityVerification: actual.isFirstIdentityVerification,
	}
})

jest.mock("./lib/hyperverge-txn-not-found", () => ({
	markHypervergeTxnNotFound: jest.fn(async () => undefined),
}))

jest.mock("./lib/sync-government-id-expiry-from-kyc", () => ({
	syncGovernmentIdExpiryFromKyc: jest.fn(async () => ({ saved: true })),
}))

jest.mock("./lib/sync-platform-name-from-kyc", () => ({
	syncPlatformNameFromKyc: jest.fn(async () => ({ saved: true })),
}))

jest.mock("./lib/sync-kyc-artifacts-from-hyperverge", () => ({
	syncKycArtifactsFromHyperverge: jest.fn(async () => ({ synced: true })),
}))

jest.mock("./hyperbot-forward-outbox", () => ({
	scheduleHyperbotForwardForDecision: jest.fn(),
	enqueueHyperbotForward: jest.fn(async () => ({ action: "enqueued", id: "ob-1" })),
	logHyperbotDecision: jest.fn(),
}))

const forward = scheduleHyperbotForwardForDecision as jest.Mock
const enqueue = enqueueHyperbotForward as jest.Mock

const flush = () => new Promise(resolve => setImmediate(resolve))

describe("HypervergeWebhookService KYC side effects", () => {
	const mockDb = require("@/common/database/database.client").db as { select: jest.Mock }
	const lmsSync = { syncEnpProfileToQlearn: jest.fn(async () => undefined) }
	const events = { emitToUser: jest.fn() }
	let service: HypervergeWebhookService

	/** Replay of an already-recorded success webhook: skips the DB transaction, runs side effects. */
	function mockSuccessTxn() {
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							id: "txn-1",
							userId: "u1",
							hvTransactionId: "hv-1",
							status: "success",
							webhookReceivedAt: new Date("2026-09-29T00:00:00Z"),
							sdkCallbackAt: null,
							rawResponseJson: { workflowKind: "onboarding" },
						},
					],
				}),
			}),
		})
	}

	const payload = { transactionId: "hv-1", applicationStatus: "auto_approved" }

	beforeEach(() => {
		jest.clearAllMocks()
		;(promoteIdentityAfterDedupe as jest.Mock).mockResolvedValue({
			promoted: true,
			firstVerification: false,
		})
		;(beginKycNameReview as jest.Mock).mockResolvedValue(undefined)
		;(settleKycNameCapture as jest.Mock).mockResolvedValue(undefined)
		;(syncPlatformNameFromKyc as jest.Mock).mockResolvedValue({ saved: true })
		service = new HypervergeWebhookService(
			{} as never,
			{} as never,
			lmsSync as never,
			{} as never,
			events as never
		)
		mockSuccessTxn()
	})

	it("does not forward a replayed decision that is already recorded", async () => {
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "enrolled",
			uid: "hv-1",
			autoVerified: false,
		})
		await service.handleVerifiedJsonPayload(payload)
		await service.handleVerifiedJsonPayload(payload, { deferSideEffects: true })
		await flush()
		expect(forward).not.toHaveBeenCalled()
	})

	it("promotes the pending identity after dedupe passes, then syncs OCR", async () => {
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "enrolled",
			uid: "hv-1",
			autoVerified: false,
		})

		await expect(service.handleVerifiedJsonPayload(payload)).resolves.toEqual({})
		expect(promoteIdentityAfterDedupe).toHaveBeenCalledWith("u1", "txn-1")
		expect(syncGovernmentIdExpiryFromKyc).toHaveBeenCalled()
		expect(events.emitToUser).toHaveBeenCalledWith("u1", "identity:updated", {
			transactionId: "hv-1",
		})
		expect(syncPlatformNameFromKyc).toHaveBeenCalled()
		expect(beginKycNameReview).not.toHaveBeenCalled()
		expect(settleKycNameCapture).not.toHaveBeenCalled()
	})

	it("asks for a name review only on the first verification, even when OCR finds no name", async () => {
		const order: string[] = []
		;(promoteIdentityAfterDedupe as jest.Mock).mockResolvedValue({
			promoted: true,
			firstVerification: true,
		})
		;(beginKycNameReview as jest.Mock).mockImplementation(async () => {
			order.push("begin")
		})
		;(syncPlatformNameFromKyc as jest.Mock).mockImplementation(async () => {
			order.push("sync")
			return { saved: false, displayName: null }
		})
		;(settleKycNameCapture as jest.Mock).mockImplementation(async () => {
			order.push("settle")
		})
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "enrolled",
			uid: "hv-1",
			autoVerified: false,
		})

		await expect(service.handleVerifiedJsonPayload(payload)).resolves.toEqual({})
		expect(order).toEqual(["begin", "sync", "settle"])
		expect(beginKycNameReview).toHaveBeenCalledWith("u1")
		expect(settleKycNameCapture).toHaveBeenCalledWith("u1")
		expect(events.emitToUser).toHaveBeenCalledTimes(2)
	})

	it("never promotes a blocked duplicate", async () => {
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "blocked",
			matchedUid: "other",
		})

		await service.handleVerifiedJsonPayload(payload)
		expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()
		expect(syncGovernmentIdExpiryFromKyc).not.toHaveBeenCalled()
		expect(events.emitToUser).toHaveBeenCalledWith("u1", "identity:updated", {
			transactionId: "hv-1",
		})
	})

	it.each(["rate_limited", "logs_error", "no_outcome"])(
		"leaves identity pending when dedupe reported %s",
		async reason => {
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({ kind: "none", reason })

			await service.handleVerifiedJsonPayload(payload)
			expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()
			expect(syncGovernmentIdExpiryFromKyc).not.toHaveBeenCalled()
		}
	)

	it("promotes when the workflow has no dedupe module", async () => {
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "none",
			reason: "no_dedupe_module",
		})

		await service.handleVerifiedJsonPayload(payload)
		expect(promoteIdentityAfterDedupe).toHaveBeenCalledWith("u1", "txn-1")
	})

	it("replies before reading Logs when called from the webhook endpoint", async () => {
		let releaseDedupe: () => void = () => {}
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockImplementation(
			() =>
				new Promise(resolve => {
					releaseDedupe = () => resolve({ kind: "enrolled", uid: "hv-1", autoVerified: false })
				})
		)

		await expect(
			service.handleVerifiedJsonPayload(payload, { deferSideEffects: true })
		).resolves.toEqual({})
		expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()

		await flush()
		expect(applyDedupeOutcomeFromKyc).toHaveBeenCalled()
		releaseDedupe()
		await flush()
		expect(promoteIdentityAfterDedupe).toHaveBeenCalledWith("u1", "txn-1")
	})

	it("runs a reviewer-approved replay in reviewer_approved mode", async () => {
		;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
			kind: "enrolled",
			uid: "hv-1",
			autoVerified: false,
		})

		await service.handleVerifiedJsonPayload(
			{ transactionId: "hv-1", applicationStatus: "manually_approved" },
			{ adminSync: true }
		)
		expect(applyDedupeOutcomeFromKyc).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ mode: "reviewer_approved", txnId: "txn-1" })
		)
	})

	describe("first delivery of a HyperVerge decision", () => {
		const mockDbFull = require("@/common/database/database.client").db as {
			select: jest.Mock
			transaction: jest.Mock
		}
		let txnSets: Record<string, unknown>[]
		let profileSets: Record<string, unknown>[]

		function mockTxnAwaitingDecision(
			rawResponseJson: Record<string, unknown>,
			profile: Record<string, unknown> = {}
		) {
			mockDbFull.select.mockReturnValue({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								id: "txn-1",
								userId: "u1",
								hvTransactionId: "hv-1",
								status: "needs_review",
								webhookReceivedAt: null,
								sdkCallbackAt: new Date("2026-10-01T00:00:00Z"),
								createdAt: new Date("2026-10-01T00:00:00Z"),
								rawResponseJson: { workflowKind: "onboarding", ...rawResponseJson },
							},
						],
					}),
				}),
			})
			txnSets = []
			profileSets = []
			mockDbFull.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
				let updates = 0
				const tx = {
					update: () => ({
						set: (patch: Record<string, unknown>) => {
							;(updates++ === 0 ? txnSets : profileSets).push(patch)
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
											subOrgId: null,
											identityStatus: "pending",
											identityVerifiedAt: null,
											identityLastExpiredAt: null,
											governmentIdValidUntil: null,
											governmentIdExpiryNoticeDismissals: [],
											governmentIdExpiryNoticeSnoozeUntil: null,
											retakeCount: 0,
											...profile,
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
		}

		it("verifies a manually approved duplicate immediately and pushes it before reading Logs", async () => {
			mockTxnAwaitingDecision({
				dedupeReview: { status: "pending", matchedUids: ["other-account"] },
			})
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({ kind: "none" })

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_approved" },
				{ deferSideEffects: true, adminSync: true }
			)

			expect(profileSets[0]).toMatchObject({
				identityStatus: "verified",
				identityReviewReason: null,
			})
			expect(txnSets[0]?.rawResponseJson).toMatchObject({
				dedupeReview: { status: "approved", reason: "manually_approved" },
			})
			expect(events.emitToUser).toHaveBeenCalledWith("u1", "identity:updated", {
				transactionId: "hv-1",
			})

			await flush()
			expect(applyDedupeOutcomeFromKyc).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({ mode: "reviewer_approved" })
			)
			expect(events.emitToUser.mock.invocationCallOrder[0]).toBeLessThan(
				(applyDedupeOutcomeFromKyc as jest.Mock).mock.invocationCallOrder[0]!
			)
		})

		it("asks for a name review when a reviewer approves the first verification", async () => {
			mockTxnAwaitingDecision({})
			;(promoteIdentityAfterDedupe as jest.Mock).mockResolvedValue({
				promoted: false,
				firstVerification: false,
			})
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
				kind: "enrolled",
				uid: "hv-1",
				autoVerified: false,
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_approved" },
				{ adminSync: true }
			)

			expect(profileSets[0]).toMatchObject({ identityStatus: "verified" })
			expect(beginKycNameReview).toHaveBeenCalledWith("u1")
			expect(settleKycNameCapture).toHaveBeenCalledWith("u1")
			expect((beginKycNameReview as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
				(settleKycNameCapture as jest.Mock).mock.invocationCallOrder[0]!
			)
		})

		it("does not ask for a name review when a reviewer approves a lapsed identity", async () => {
			mockTxnAwaitingDecision(
				{},
				{
					identityStatus: "unverified",
					identityVerifiedAt: null,
					identityLastExpiredAt: new Date("2026-09-01T00:00:00.000Z"),
				}
			)
			;(promoteIdentityAfterDedupe as jest.Mock).mockResolvedValue({
				promoted: false,
				firstVerification: false,
			})
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
				kind: "enrolled",
				uid: "hv-1",
				autoVerified: false,
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_approved" },
				{ adminSync: true }
			)

			expect(beginKycNameReview).not.toHaveBeenCalled()
			expect(settleKycNameCapture).not.toHaveBeenCalled()
		})

		it("does not ask for a name review when a reviewer approval is blocked", async () => {
			mockTxnAwaitingDecision({})
			;(promoteIdentityAfterDedupe as jest.Mock).mockResolvedValue({
				promoted: false,
				firstVerification: false,
			})
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
				kind: "blocked",
				matchedUid: "other",
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_approved" },
				{ adminSync: true }
			)

			expect(beginKycNameReview).not.toHaveBeenCalled()
			expect(settleKycNameCapture).not.toHaveBeenCalled()
			expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()
		})

		it("does not let an approval lift a blocklist rejection", async () => {
			mockTxnAwaitingDecision({
				dedupeReview: { status: "rejected", blocklisted: true },
			})
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
				kind: "blocked",
				matchedUid: null,
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_approved" },
				{ adminSync: true }
			)
			expect(profileSets).toHaveLength(0)
			expect(applyDedupeOutcomeFromKyc).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({ mode: "decide" })
			)
		})

		it("blocks a manually declined suspected duplicate in the same write, with one push", async () => {
			mockTxnAwaitingDecision({
				dedupeReview: { status: "pending", matchedUids: ["other-account"] },
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true }
			)

			expect(profileSets[0]).toMatchObject({
				identityStatus: "failed",
				identityReviewReason: "dedupe_match",
				identityReviewMatchedUid: "other-account",
			})
			expect(txnSets[0]?.rawResponseJson).toMatchObject({
				dedupeReview: { status: "rejected", decidedBy: "manually_declined" },
			})
			expect(events.emitToUser).toHaveBeenCalledTimes(1)
			expect(applyDedupeOutcomeFromKyc).not.toHaveBeenCalled()
		})

		it("forces a face_dedupe decline even without a pending hold", async () => {
			mockTxnAwaitingDecision({})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true, manualDeclineReason: "face_dedupe" }
			)

			expect(profileSets[0]).toMatchObject({
				identityStatus: "failed",
				identityReviewReason: "dedupe_match",
			})
			expect(txnSets[0]?.rawResponseJson).toMatchObject({
				dedupeReview: { status: "rejected", decidedBy: "manually_declined" },
			})
			expect(applyDedupeOutcomeFromKyc).not.toHaveBeenCalled()
		})

		it("plain_decline fails without dedupe_match even when a pending hold existed", async () => {
			mockTxnAwaitingDecision({
				dedupeReview: { status: "pending", matchedUids: ["other-account"] },
			})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true, manualDeclineReason: "plain_decline" }
			)

			expect(profileSets[0]).toMatchObject({
				identityStatus: "failed",
				identityReviewReason: null,
			})
			expect(txnSets[0]?.rawResponseJson).toMatchObject({
				dedupeReview: {
					status: "dismissed",
					reason: "plain_manual_decline",
					decidedBy: "manually_declined",
				},
			})
		})

		it("keeps a plain decline on the normal failed path", async () => {
			mockTxnAwaitingDecision({})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true }
			)

			expect(profileSets[0]).toMatchObject({ identityStatus: "failed", identityReviewReason: null })
		})

		it("clears the stored Results snapshot so the new decision is read once", async () => {
			mockTxnAwaitingDecision({})

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true }
			)

			expect(txnSets[0]).toMatchObject({ hvResultsJson: null, hvResultsFetchedAt: null })
		})

		it("keeps the Results snapshot the admin sync just stored", async () => {
			mockTxnAwaitingDecision({ hvManualDecision: { status: "manually_declined", at: "x" } })

			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "manually_declined" },
				{ adminSync: true, keepResultsSnapshot: true }
			)

			expect(txnSets[0]).not.toHaveProperty("hvResultsJson")
			expect(txnSets[0]?.rawResponseJson).not.toHaveProperty("hvManualDecision")
		})

		it.each(["manually_approved", "manually_declined"])(
			"only records a %s webhook as ready for superadmin sync",
			async applicationStatus => {
				mockTxnAwaitingDecision({})

				await service.handleVerifiedJsonPayload(
					{ transactionId: "hv-1", applicationStatus },
					{ deferSideEffects: true }
				)
				await flush()

				expect(txnSets).toHaveLength(1)
				expect(txnSets[0]).not.toHaveProperty("status")
				expect(txnSets[0]?.rawResponseJson).toMatchObject({
					workflowKind: "onboarding",
					hvManualDecision: { status: applicationStatus },
				})
				expect(profileSets).toHaveLength(0)
				expect(applyDedupeOutcomeFromKyc).not.toHaveBeenCalled()
				expect(events.emitToUser).not.toHaveBeenCalled()
			}
		)

		describe("Hyper Bot forward", () => {
			it("forwards a decline once refresh or reconcile applies it", async () => {
				mockTxnAwaitingDecision({})
				const applied = {
					transactionId: "hv-1",
					applicationStatus: "auto_declined",
					status: "auto_declined",
				}
				await service.handleVerifiedJsonPayload(applied, {
					deferSideEffects: true,
					logsReady: true,
				})

				expect(txnSets[0]).toMatchObject({ status: "fail" })
				expect(forward).toHaveBeenCalledTimes(1)
				expect(forward).toHaveBeenCalledWith(applied, "auto_declined", "reconcile")
			})

			it("forwards a signed webhook decision from the shared path", async () => {
				mockTxnAwaitingDecision({})
				const webhook = {
					transactionId: "hv-1",
					applicationStatus: "auto_approved",
					eventType: "FINISH_TRANSACTION_WEBHOOK",
				}
				await service.handleVerifiedJsonPayload(webhook, {
					deferSideEffects: true,
					origin: "webhook",
				})
				await flush()

				expect(forward).toHaveBeenCalledTimes(1)
				expect(forward).toHaveBeenCalledWith(webhook, "auto_approved", "webhook")
			})

			it("forwards a reviewer decision when the admin sync applies it", async () => {
				mockTxnAwaitingDecision({})
				const decision = { transactionId: "hv-1", applicationStatus: "manually_declined" }
				await service.handleVerifiedJsonPayload(decision, {
					adminSync: true,
					manualDeclineReason: "plain_decline",
				})

				expect(forward).toHaveBeenCalledWith(decision, "manually_declined", "admin_sync")
			})

			it("does not forward a reviewer decision that is only recorded as ready", async () => {
				mockTxnAwaitingDecision({})
				mockDbFull.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
					await fn({
						update: () => ({ set: () => ({ where: async () => undefined }) }),
						insert: () => ({ values: async () => undefined }),
					})
				})
				await service.handleVerifiedJsonPayload({
					transactionId: "hv-1",
					applicationStatus: "manually_approved",
				})

				expect(forward).not.toHaveBeenCalled()
			})

			describe("result for a transaction the facility has no record of", () => {
				function mockNoTxn() {
					mockDbFull.select.mockReturnValue({
						from: () => ({ where: () => ({ limit: async () => [] }) }),
					})
				}
				const unknownWebhook = {
					transactionId: "c6cbbec0-unknown",
					applicationStatus: "auto_declined",
					status: "auto_declined",
					workflowId: "workflow_abc",
					appId: "app_xyz",
					eventType: "FINISH_TRANSACTION_WEBHOOK",
				}

				it("forwards a signed webhook as notarioRecord false and answers without throwing", async () => {
					mockNoTxn()
					const outcome = await service.handleVerifiedJsonPayload(unknownWebhook, {
						deferSideEffects: true,
						origin: "webhook",
					})

					expect(outcome).toEqual({ unknownTransaction: true })
					expect(enqueue).toHaveBeenCalledTimes(1)
					expect(enqueue).toHaveBeenCalledWith({
						webhook: unknownWebhook,
						applicationStatus: "auto_declined",
						origin: "webhook",
						notarioRecord: false,
					})
					expect(forward).not.toHaveBeenCalled()
					// Nothing is created for an unknown transaction.
					expect(mockDbFull.transaction).not.toHaveBeenCalled()
					expect(events.emitToUser).not.toHaveBeenCalled()
				})

				it("still rejects an unknown transaction on internal paths", async () => {
					mockNoTxn()
					await expect(
						service.handleVerifiedJsonPayload({
							transactionId: "nope",
							applicationStatus: "auto_approved",
						})
					).rejects.toBeInstanceOf(NotFoundException)
					expect(enqueue).not.toHaveBeenCalled()
				})
			})
		})

		it("records a needs_review webhook without reading Logs", async () => {
			mockTxnAwaitingDecision({})
			mockDbFull.select.mockReturnValue({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								id: "txn-1",
								userId: "u1",
								hvTransactionId: "hv-1",
								status: "started",
								webhookReceivedAt: null,
								sdkCallbackAt: null,
								createdAt: new Date("2026-10-01T00:00:00Z"),
								rawResponseJson: { workflowKind: "onboarding" },
							},
						],
					}),
				}),
			})
			await service.handleVerifiedJsonPayload(
				{ transactionId: "hv-1", applicationStatus: "needs_review" },
				{ deferSideEffects: true }
			)
			await flush()

			expect(txnSets[0]).toMatchObject({ status: "needs_review" })
			expect(profileSets[0]).toMatchObject({ identityStatus: "pending" })
			expect(applyDedupeOutcomeFromKyc).not.toHaveBeenCalled()
			expect(events.emitToUser).toHaveBeenCalledTimes(1)
		})
	})
})
