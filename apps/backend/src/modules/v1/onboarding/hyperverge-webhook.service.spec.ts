import { HypervergeWebhookService } from "./hyperverge-webhook.service"
import { applyDedupeOutcomeFromKyc } from "./lib/apply-dedupe-outcome-from-kyc"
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

jest.mock("./lib/apply-dedupe-outcome-from-kyc", () => ({
	applyDedupeOutcomeFromKyc: jest.fn(),
	dedupeReviewDecisionFromTxnRaw: jest.fn(() => null),
}))

jest.mock("./lib/apply-stale-identity-from-hyperverge", () => ({
	applyStaleIdentityFromHypervergeOutcome: jest.fn(async () => false),
}))

jest.mock("./lib/promote-identity-after-dedupe", () => ({
	promoteIdentityAfterDedupe: jest.fn(async () => true),
}))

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
		service = new HypervergeWebhookService(
			{} as never,
			{} as never,
			lmsSync as never,
			{} as never,
			events as never
		)
		mockSuccessTxn()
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

	describe("checkDuplicateEarly", () => {
		it("runs dedupe in block-only mode and pushes identity:updated on a block", async () => {
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({
				kind: "blocked",
				matchedUid: "other",
			})

			await expect(
				service.checkDuplicateEarly({ id: "txn-1", userId: "u1" }, "hv-1", [0])
			).resolves.toEqual({ kind: "blocked", matchedUid: "other" })
			expect(applyDedupeOutcomeFromKyc).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({ blockOnly: true, logsRetryDelaysMs: [0], txnId: "txn-1" })
			)
			expect(events.emitToUser).toHaveBeenCalledWith("u1", "identity:updated", {
				transactionId: "hv-1",
			})
			expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()
		})

		it("stays quiet when the check is clear", async () => {
			;(applyDedupeOutcomeFromKyc as jest.Mock).mockResolvedValue({ kind: "clear" })

			await service.checkDuplicateEarly({ id: "txn-1", userId: "u1" }, "hv-1", [0])
			expect(events.emitToUser).not.toHaveBeenCalled()
			expect(promoteIdentityAfterDedupe).not.toHaveBeenCalled()
		})
	})
})
