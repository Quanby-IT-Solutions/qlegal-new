import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { RedisService } from "@/common/redis/redis.service"

import { HypervergeStatusRefreshService } from "./hyperverge-status-refresh.service"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => {
	class HypervergeRateLimitError extends Error {}
	class HypervergeTransactionNotFoundError extends Error {}
	return {
		__esModule: true,
		HypervergeKycLogsService: class HypervergeKycLogsService {},
		HypervergeRateLimitError,
		HypervergeTransactionNotFoundError,
	}
})

jest.mock("./hyperverge-webhook.service", () => ({
	__esModule: true,
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("./lib/apply-dedupe-outcome-from-kyc", () => ({
	dedupeReviewDecisionFromTxnRaw: (raw: { dedupeReview?: { status?: string } } | null) =>
		raw?.dedupeReview?.status ?? null,
	earlyDedupeStatusFromTxnRaw: (raw: { earlyDedupe?: { status?: string } } | null) =>
		raw?.earlyDedupe?.status ?? null,
}))

type Txn = {
	id: string
	hvTransactionId: string
	status: string
	rawResponseJson: Record<string, unknown>
	sdkCallbackAt: Date | null
	webhookReceivedAt: Date | null
	createdAt: Date
	deletedAt: null
}

const T0 = new Date("2026-09-29T03:00:00.000Z")

describe("HypervergeStatusRefreshService", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}
	let profile: { identityStatus: string; latestHypervergeTxnId: string | null } | null
	let txns: Map<string, Txn>
	let kycLogs: { getKycLogs: jest.Mock }
	let webhook: { handleVerifiedJsonPayload: jest.Mock; checkDuplicateEarly: jest.Mock }
	let service: HypervergeStatusRefreshService
	const updateSet = jest.fn()

	function addTxn(overrides: Partial<Txn> & { id: string }): Txn {
		const txn: Txn = {
			hvTransactionId: `hv-${overrides.id}`,
			status: "needs_review",
			rawResponseJson: { workflowKind: "onboarding", applicationStatus: "needs_review" },
			sdkCallbackAt: T0,
			webhookReceivedAt: null,
			createdAt: T0,
			deletedAt: null,
			...overrides,
		}
		txns.set(txn.id, txn)
		profile = { identityStatus: "pending", latestHypervergeTxnId: txn.id }
		return txn
	}

	function refresh(at: Date) {
		jest.setSystemTime(at)
		return service.refreshPendingHypervergeStatus("u1", at)
	}

	const after = (ms: number) => new Date(T0.getTime() + ms)

	beforeEach(() => {
		jest.useFakeTimers({ now: T0 })
		delete process.env.HYPERVERGE_REFRESH_MAX_RPM
		profile = null
		txns = new Map()
		updateSet.mockReset()
		mockDb.select.mockImplementation(() => ({
			from: (table: unknown) => ({
				where: () => ({
					limit: async () => {
						if (table === enpProfiles) return profile ? [profile] : []
						if (table === clientProfiles) return []
						if (table === hypervergeTransactions) {
							const id = profile?.latestHypervergeTxnId
							const txn = id ? txns.get(id) : undefined
							return txn ? [txn] : []
						}
						return []
					},
				}),
			}),
		}))
		mockDb.update.mockImplementation(() => ({
			set: (values: unknown) => {
				updateSet(values)
				return { where: async () => undefined }
			},
		}))
		kycLogs = {
			getKycLogs: jest.fn(async () => ({ result: { applicationStatus: "manually_approved" } })),
		}
		webhook = {
			handleVerifiedJsonPayload: jest.fn(async () => ({})),
			checkDuplicateEarly: jest.fn(async () => ({ kind: "none", reason: "no_outcome" })),
		}
		const redis = { getClient: () => null } as unknown as RedisService
		service = new HypervergeStatusRefreshService(
			kycLogs as unknown as HypervergeKycLogsService,
			webhook as unknown as HypervergeWebhookService,
			new SlidingWindowRateLimitService(redis)
		)
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("returns none when the identity is not pending", async () => {
		addTxn({ id: "t1" })
		profile = { identityStatus: "verified", latestHypervergeTxnId: "t1" }
		await expect(refresh(T0)).resolves.toEqual({ result: "none" })
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("returns none for a blocked duplicate or a not-found transaction", async () => {
		addTxn({ id: "t1", rawResponseJson: { dedupeReview: { status: "rejected" } } })
		await expect(refresh(T0)).resolves.toEqual({ result: "none" })
		addTxn({ id: "t2", rawResponseJson: { lastReconcileSkip: "transaction_not_found" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "none" })
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("applies a manual approval through the webhook handler", async () => {
		addTxn({ id: "t1" })
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledWith("hv-t1", { fresh: true })
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-t1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			{ deferSideEffects: true, logsReady: true }
		)
	})

	it("returns unchanged and records the attempt while HyperVerge still reports review", async () => {
		addTxn({ id: "t1" })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(updateSet).toHaveBeenCalledTimes(1)
		expect(webhook.checkDuplicateEarly).toHaveBeenCalledWith(
			expect.objectContaining({ id: "t1" }),
			"hv-t1",
			[0]
		)
	})

	it("returns updated when the early duplicate check blocks during review", async () => {
		addTxn({ id: "t1" })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		webhook.checkDuplicateEarly.mockResolvedValue({ kind: "blocked", matchedUid: "other" })
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("skips the early duplicate check once it came back clear", async () => {
		addTxn({
			id: "t1",
			rawResponseJson: { workflowKind: "onboarding", earlyDedupe: { status: "clear" } },
		})
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		expect(webhook.checkDuplicateEarly).not.toHaveBeenCalled()
	})

	it("returns unchanged on a HyperVerge rate limit", async () => {
		addTxn({ id: "t1" })
		kycLogs.getKycLogs.mockRejectedValue(new HypervergeRateLimitError("429"))
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
	})

	it("throttles a young transaction to one refresh per 15 seconds", async () => {
		addTxn({ id: "t1" })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		await expect(refresh(after(10_000))).resolves.toEqual({ result: "throttled" })
		await expect(refresh(after(16_000))).resolves.toEqual({ result: "unchanged" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(2)
	})

	it("uses a 2-minute interval for a transaction under an hour old", async () => {
		addTxn({ id: "t1", sdkCallbackAt: new Date(T0.getTime() - 30 * 60_000) })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await refresh(T0)
		await expect(refresh(after(31_000))).resolves.toEqual({ result: "throttled" })
		await expect(refresh(after(121_000))).resolves.toEqual({ result: "unchanged" })
	})

	it("uses a 10-minute interval for an older transaction", async () => {
		addTxn({ id: "t1", sdkCallbackAt: new Date(T0.getTime() - 2 * 60 * 60_000) })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await refresh(T0)
		await expect(refresh(after(121_000))).resolves.toEqual({ result: "throttled" })
		await expect(refresh(after(601_000))).resolves.toEqual({ result: "unchanged" })
	})

	it("stops at the global cap without calling HyperVerge", async () => {
		process.env.HYPERVERGE_REFRESH_MAX_RPM = "1"
		addTxn({ id: "a" })
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		addTxn({ id: "b" })
		await expect(refresh(after(1_000))).resolves.toEqual({ result: "throttled" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
	})

	it("does not spend a global slot when the per-transaction interval denies", async () => {
		process.env.HYPERVERGE_REFRESH_MAX_RPM = "2"
		addTxn({ id: "a" })
		kycLogs.getKycLogs.mockResolvedValue({ result: { applicationStatus: "needs_review" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		await expect(refresh(after(1_000))).resolves.toEqual({ result: "throttled" })
		addTxn({ id: "b" })
		await expect(refresh(after(2_000))).resolves.toEqual({ result: "unchanged" })
		addTxn({ id: "c" })
		await expect(refresh(after(3_000))).resolves.toEqual({ result: "throttled" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(2)
	})

	it("kicks a success-pending transaction without a status Logs call, at most every 5 minutes", async () => {
		addTxn({
			id: "t1",
			status: "success",
			rawResponseJson: { workflowKind: "onboarding", applicationStatus: "auto_approved" },
		})
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{ transactionId: "hv-t1", applicationStatus: "auto_approved", status: "auto_approved" },
			{ deferSideEffects: true, logsReady: true }
		)
		await expect(refresh(after(31_000))).resolves.toEqual({ result: "throttled" })
		await expect(refresh(after(5 * 60_000 + 1_000))).resolves.toEqual({ result: "updated" })
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledTimes(2)
	})

	it("skips the kick while a recent webhook's side effects are still running", async () => {
		addTxn({
			id: "t1",
			status: "success",
			webhookReceivedAt: new Date(T0.getTime() - 60_000),
			rawResponseJson: { workflowKind: "onboarding", applicationStatus: "auto_approved" },
		})
		await expect(refresh(T0)).resolves.toEqual({ result: "throttled" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})
})
