import { clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { RedisService } from "@/common/redis/redis.service"

import { HypervergeStatusRefreshService } from "./hyperverge-status-refresh.service"
import { HypervergeWebhookService } from "./hyperverge-webhook.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))

jest.mock("./hyperverge-webhook.service", () => ({
	__esModule: true,
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("./lib/apply-dedupe-outcome-from-kyc", () => ({
	dedupeReviewDecisionFromTxnRaw: (raw: { dedupeReview?: { status?: string } } | null) =>
		raw?.dedupeReview?.status ?? null,
}))

type Txn = {
	id: string
	hvTransactionId: string
	status: string
	rawResponseJson: Record<string, unknown>
	hvResultsJson: Record<string, unknown> | null
	sdkCallbackAt: Date | null
	webhookReceivedAt: Date | null
	createdAt: Date
	deletedAt: null
}

const T0 = new Date("2026-09-29T03:00:00.000Z")

function storedResults(applicationStatus: string) {
	return {
		default: {
			logs: { status: "success", result: { applicationStatus } },
			at: T0.toISOString(),
			source: "output",
		},
	}
}

describe("HypervergeStatusRefreshService", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}
	let profile: { identityStatus: string; latestHypervergeTxnId: string | null } | null
	let txns: Map<string, Txn>
	let webhook: { handleVerifiedJsonPayload: jest.Mock }
	let service: HypervergeStatusRefreshService

	function addTxn(overrides: Partial<Txn> & { id: string }): Txn {
		const txn: Txn = {
			hvTransactionId: `hv-${overrides.id}`,
			status: "needs_review",
			rawResponseJson: { workflowKind: "onboarding", applicationStatus: "needs_review" },
			hvResultsJson: null,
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
		profile = null
		txns = new Map()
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
		webhook = {
			handleVerifiedJsonPayload: jest.fn(async () => ({})),
		}
		const redis = { getClient: () => null } as unknown as RedisService
		service = new HypervergeStatusRefreshService(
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
	})

	it("returns none for a blocked duplicate or a not-found transaction", async () => {
		addTxn({ id: "t1", rawResponseJson: { dedupeReview: { status: "rejected" } } })
		await expect(refresh(T0)).resolves.toEqual({ result: "none" })
		addTxn({ id: "t2", rawResponseJson: { lastReconcileSkip: "transaction_not_found" } })
		await expect(refresh(T0)).resolves.toEqual({ result: "none" })
	})

	it("applies a stored decision through the webhook handler", async () => {
		addTxn({ id: "t1", hvResultsJson: storedResults("auto_approved") })
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-t1",
				applicationStatus: "auto_approved",
				status: "auto_approved",
			},
			{ deferSideEffects: true, logsReady: true, origin: "refresh" }
		)
	})

	it("returns unchanged while the stored result is still under review", async () => {
		addTxn({ id: "t1", hvResultsJson: storedResults("needs_review") })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		await expect(refresh(after(15_000))).resolves.toEqual({ result: "unchanged" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("returns unchanged when nothing has been stored yet", async () => {
		addTxn({ id: "t1" })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("ignores an in-flight stored status", async () => {
		addTxn({ id: "t1", hvResultsJson: storedResults("kyc_in_progress") })
		await expect(refresh(T0)).resolves.toEqual({ result: "unchanged" })
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it("kicks a success-pending transaction at most every 5 minutes", async () => {
		addTxn({
			id: "t1",
			status: "success",
			rawResponseJson: { workflowKind: "onboarding", applicationStatus: "auto_approved" },
		})
		await expect(refresh(T0)).resolves.toEqual({ result: "updated" })
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{ transactionId: "hv-t1", applicationStatus: "auto_approved", status: "auto_approved" },
			{ deferSideEffects: true, logsReady: true, origin: "refresh" }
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
