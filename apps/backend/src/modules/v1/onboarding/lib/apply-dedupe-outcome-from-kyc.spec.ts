import type { DedupeOutcome } from "@/services/hyperverge/hyperverge-dedupe-faceauth"
import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"

import { applyDedupeOutcomeFromKyc } from "./apply-dedupe-outcome-from-kyc"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({ env: {} }))

const mockDb = require("@/common/database/database.client").db as {
	select: jest.Mock
	update: jest.Mock
	insert: jest.Mock
}

function selectReturning(rows: unknown[]) {
	const where = () => ({
		limit: async () => rows,
		then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
			Promise.resolve(rows).then(resolve, reject),
	})
	return { from: () => ({ where }) }
}

const kycLogs = { getKycLogs: jest.fn() } as unknown as HypervergeKycLogsService

const baseArgs = {
	userId: "user-1",
	txnId: "txn-row-1",
	hvTransactionId: "hv-own-1",
	actorUserId: "user-1",
}

const outcome = (overrides: Partial<DedupeOutcome> = {}): DedupeOutcome => ({
	enrolled: false,
	action: "manual_review",
	matchedUids: [],
	blocklisted: false,
	reason: null,
	unidentifiedMatchCount: 0,
	...overrides,
})

const heldProfile = {
	subOrgId: null,
	hypervergeDedupeUid: null,
	hypervergeDedupeEnrolledAt: null,
	identityReviewReason: null,
}

describe("applyDedupeOutcomeFromKyc", () => {
	let updateSets: unknown[]
	let inserted: unknown[]

	beforeEach(() => {
		jest.clearAllMocks()
		updateSets = []
		inserted = []
		mockDb.update.mockImplementation(() => ({
			set: (patch: unknown) => {
				updateSets.push(patch)
				return { where: async () => undefined }
			},
		}))
		mockDb.insert.mockImplementation(() => ({
			values: async (v: unknown) => {
				inserted.push(v)
			},
		}))
	})

	it("blocks identity when the face matches another account", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "needs_review" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1" }]))
			.mockReturnValueOnce(
				selectReturning([
					{
						subOrgId: "org-1",
						hypervergeDedupeUid: null,
						hypervergeDedupeEnrolledAt: null,
						identityReviewReason: null,
					},
				])
			)

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ matchedUids: ["hv-other-9"] }),
		})

		expect(result).toEqual({ kind: "blocked", matchedUid: "hv-other-9" })
		expect(updateSets[0]).toMatchObject({
			identityStatus: "failed",
			identityVerifiedAt: null,
			identityReviewReason: "dedupe_match",
			identityReviewMatchedUid: "hv-other-9",
			hypervergeDedupeUid: null,
			latestHypervergeTxnId: "txn-row-1",
		})
		expect(updateSets[1]).toMatchObject({
			status: "fail",
			rawResponseJson: {
				dedupeReview: { status: "rejected", reason: "duplicate_identity" },
			},
		})
		expect(inserted[0]).toMatchObject({ eventType: "hyperverge_dedupe_blocked" })
	})

	it("does not block when a matched identity belongs to another platform", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "needs_review" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }]))
			.mockReturnValueOnce(selectReturning([{ ...heldProfile, platformId: "qlegal" }]))
			.mockReturnValueOnce(selectReturning([]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ matchedUids: ["hv-notario-9"] }),
		})

		expect(result).toEqual({ kind: "none" })
		expect(updateSets).toHaveLength(0)
		expect(inserted).toHaveLength(0)
	})

	it("blocks when a matched identity belongs to another account on the same platform", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "needs_review" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }]))
			.mockReturnValueOnce(selectReturning([{ ...heldProfile, platformId: "qlegal" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-other-9" }]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ matchedUids: ["hv-other-9"] }),
		})

		expect(result).toEqual({ kind: "blocked", matchedUid: "hv-other-9" })
		expect(updateSets[0]).toMatchObject({
			identityStatus: "failed",
			identityReviewReason: "dedupe_match",
			identityReviewMatchedUid: "hv-other-9",
		})
		expect(inserted[0]).toMatchObject({
			eventType: "hyperverge_dedupe_blocked",
			payload: {
				foreignMatchedUids: ["hv-other-9"],
				ignoredCrossPlatformMatchedUids: [],
			},
		})
	})

	it("enrolls instead of blocking when the only match is the user's own earlier KYC", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(
				selectReturning([{ hvTransactionId: "hv-own-1" }, { hvTransactionId: "hv-own-0" }])
			)
			.mockReturnValueOnce(
				selectReturning([
					{
						subOrgId: null,
						hypervergeDedupeUid: null,
						hypervergeDedupeEnrolledAt: null,
						identityReviewReason: null,
					},
				])
			)

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ action: "pass", matchedUids: ["hv-own-0"] }),
		})

		expect(result.kind).toBe("enrolled")
		expect(inserted[0]).toMatchObject({ eventType: "hyperverge_dedupe_enrolled" })
	})

	it("keeps an already-blocked transaction blocked on replay", async () => {
		mockDb.select
			.mockReturnValueOnce(
				selectReturning([
					{ rawResponseJson: { dedupeReview: { status: "rejected" } }, status: "success" },
				])
			)
			.mockReturnValueOnce(
				selectReturning([{ latestHypervergeTxnId: "txn-row-1", identityStatus: "verified" }])
			)

		const result = await applyDedupeOutcomeFromKyc(kycLogs, baseArgs)

		expect(result).toEqual({ kind: "blocked", matchedUid: null })
		expect(updateSets[0]).toMatchObject({ status: "fail" })
		expect(updateSets[1]).toMatchObject({
			identityStatus: "failed",
			identityReviewReason: "dedupe_match",
		})
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("stops retrying Logs after a HyperVerge rate limit", async () => {
		mockDb.select.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
		;(kycLogs.getKycLogs as jest.Mock).mockRejectedValue(new HypervergeRateLimitError("slow down"))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0, 0, 0],
		})

		expect(result).toEqual({ kind: "none", reason: "rate_limited" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
	})

	it("reports not-found without retrying", async () => {
		mockDb.select.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
		;(kycLogs.getKycLogs as jest.Mock).mockRejectedValue(
			new HypervergeTransactionNotFoundError("hv-own-1", 404, "not found")
		)

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0, 0, 0],
		})

		expect(result).toEqual({ kind: "none", reason: "not_found" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
	})

	it("asks for fresh Logs on retries when logs lack dedupe", async () => {
		mockDb.select.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
		;(kycLogs.getKycLogs as jest.Mock).mockResolvedValue({ status: "success", result: {} })

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0, 0],
		})

		expect(result).toEqual({ kind: "none", reason: "no_outcome" })
		expect(kycLogs.getKycLogs).toHaveBeenNthCalledWith(1, "hv-own-1", {
			fresh: false,
			requireModules: true,
		})
		expect(kycLogs.getKycLogs).toHaveBeenNthCalledWith(2, "hv-own-1", {
			fresh: true,
			requireModules: true,
		})
	})

	it("keeps retrying when Output userDetails lack dedupe counts", async () => {
		mockDb.select.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
		;(kycLogs.getKycLogs as jest.Mock).mockResolvedValue({
			status: "success",
			result: { userDetails: { name: "Jane" } },
		})

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0, 0, 0],
		})

		expect(result).toEqual({ kind: "none", reason: "no_outcome" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(3)
	})

	it("blocks from Link KYC module matches fetched with requireModules", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }]))
			.mockReturnValueOnce(selectReturning([heldProfile]))
		;(kycLogs.getKycLogs as jest.Mock).mockResolvedValue({
			status: "success",
			result: {
				results: [
					{
						moduleId: "module_dedupe",
						apiResponse: {
							result: {
								data: {
									isEnrolled: { value: "yes", reason: "NA" },
									matches: { internal: [{ transactionId: "hv-other-9" }] },
								},
								summary: { action: "Pass" },
							},
						},
					},
				],
			},
		})

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0],
		})

		expect(result).toEqual({ kind: "blocked", matchedUid: "hv-other-9" })
		expect(inserted[0]).toMatchObject({ eventType: "hyperverge_dedupe_blocked" })
	})

	it("blocks when Output counts show more matches than the user's own KYC records", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(
				selectReturning([
					{ hvTransactionId: "hv-own-1", rawResponseJson: {} },
					{ hvTransactionId: "hv-own-0", rawResponseJson: {} },
					{ hvTransactionId: "hv-live-1", rawResponseJson: { workflowKind: "liveness" } },
				])
			)
			.mockReturnValueOnce(selectReturning([heldProfile]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ unidentifiedMatchCount: 2 }),
		})

		expect(result).toEqual({ kind: "blocked", matchedUid: null })
		expect(updateSets[0]).toMatchObject({
			identityStatus: "failed",
			identityReviewReason: "dedupe_match",
		})
		expect(inserted[0]).toMatchObject({
			eventType: "hyperverge_dedupe_blocked",
			payload: { unidentifiedMatchCount: 2, ownPriorKycCount: 1 },
		})
	})

	it("does not block tenant-scoped profiles from count-only matches without platform identity", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }]))
			.mockReturnValueOnce(selectReturning([{ ...heldProfile, platformId: "qlegal" }]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ unidentifiedMatchCount: 2 }),
		})

		expect(result).toEqual({ kind: "none" })
		expect(updateSets).toHaveLength(0)
		expect(inserted).toHaveLength(0)
	})

	it("blocks on an Output blocklist count", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }]))
			.mockReturnValueOnce(selectReturning([heldProfile]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ blocklisted: true }),
		})

		expect(result).toEqual({ kind: "blocked", matchedUid: null })
	})

	it("does not block when Output match counts fit within the user's own KYC records", async () => {
		mockDb.select
			.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
			.mockReturnValueOnce(
				selectReturning([
					{ hvTransactionId: "hv-own-1", rawResponseJson: {} },
					{ hvTransactionId: "hv-own-0", rawResponseJson: {} },
				])
			)
			.mockReturnValueOnce(selectReturning([heldProfile]))

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			outcome: outcome({ unidentifiedMatchCount: 1 }),
		})

		expect(result).toEqual({ kind: "none" })
		expect(inserted).toHaveLength(0)
	})

	describe("hold", () => {
		it("records a foreign match for HyperVerge's reviewer without touching the profile", async () => {
			mockDb.select
				.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "needs_review" }]))
				.mockReturnValueOnce(
					selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }])
				)
				.mockReturnValueOnce(selectReturning([heldProfile]))

			const result = await applyDedupeOutcomeFromKyc(kycLogs, {
				...baseArgs,
				outcome: outcome({ matchedUids: ["hv-other-9"] }),
				mode: "hold",
			})

			expect(result).toEqual({ kind: "held", matchedUid: "hv-other-9" })
			expect(updateSets).toHaveLength(1)
			expect(updateSets[0]).not.toHaveProperty("identityStatus")
			expect(updateSets[0]).not.toHaveProperty("status")
			expect(updateSets[0]).toMatchObject({
				rawResponseJson: {
					dedupeReview: {
						status: "pending",
						reason: "duplicate_suspected",
						matchedUids: ["hv-other-9"],
					},
				},
			})
			expect(inserted[0]).toMatchObject({ eventType: "hyperverge_dedupe_review_pending" })
		})

		it("still auto-verifies a re-KYC that only matches the user's own record", async () => {
			mockDb.select
				.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "needs_review" }]))
				.mockReturnValueOnce(
					selectReturning([
						{ hvTransactionId: "hv-own-1", rawResponseJson: {} },
						{ hvTransactionId: "hv-own-0", rawResponseJson: {} },
					])
				)
				.mockReturnValueOnce(selectReturning([heldProfile]))

			const result = await applyDedupeOutcomeFromKyc(kycLogs, {
				...baseArgs,
				outcome: outcome({ matchedUids: ["hv-own-0"] }),
				mode: "hold",
			})

			expect(result).toEqual({ kind: "enrolled", uid: "hv-own-0", autoVerified: true })
		})
	})

	describe("reviewer_approved", () => {
		it("enrolls an approved duplicate instead of blocking it", async () => {
			mockDb.select
				.mockReturnValueOnce(
					selectReturning([
						{
							rawResponseJson: { dedupeReview: { status: "approved" } },
							status: "success",
						},
					])
				)
				.mockReturnValueOnce(
					selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }])
				)
				.mockReturnValueOnce(selectReturning([heldProfile]))

			const result = await applyDedupeOutcomeFromKyc(kycLogs, {
				...baseArgs,
				outcome: outcome({ enrolled: true, matchedUids: ["hv-other-9"] }),
				mode: "reviewer_approved",
			})

			expect(result).toEqual({ kind: "enrolled", uid: "hv-own-1", autoVerified: false })
			expect(updateSets[0]).not.toHaveProperty("identityStatus")
			expect(updateSets[0]).toMatchObject({ hypervergeDedupeUid: "hv-own-1" })
			expect(inserted.map(e => (e as { eventType: string }).eventType)).toEqual([
				"hyperverge_dedupe_review_approved",
				"hyperverge_dedupe_enrolled",
			])
		})

		it("still blocks a blocklist hit", async () => {
			mockDb.select
				.mockReturnValueOnce(
					selectReturning([
						{
							rawResponseJson: { dedupeReview: { status: "approved" } },
							status: "success",
						},
					])
				)
				.mockReturnValueOnce(
					selectReturning([{ hvTransactionId: "hv-own-1", rawResponseJson: {} }])
				)
				.mockReturnValueOnce(selectReturning([heldProfile]))

			const result = await applyDedupeOutcomeFromKyc(kycLogs, {
				...baseArgs,
				outcome: outcome({ blocklisted: true }),
				mode: "reviewer_approved",
			})

			expect(result).toEqual({ kind: "blocked", matchedUid: null })
			expect(updateSets[0]).toMatchObject({
				identityStatus: "failed",
				identityReviewReason: "dedupe_match",
			})
		})
	})

	it("skips an approved review in decide mode", async () => {
		mockDb.select.mockReturnValueOnce(
			selectReturning([
				{ rawResponseJson: { dedupeReview: { status: "approved" } }, status: "success" },
			])
		)

		await expect(applyDedupeOutcomeFromKyc(kycLogs, baseArgs)).resolves.toEqual({
			kind: "skipped_resolved",
		})
	})

	it("stops retrying when complete Logs have no dedupe entry", async () => {
		mockDb.select.mockReturnValueOnce(selectReturning([{ rawResponseJson: {}, status: "success" }]))
		;(kycLogs.getKycLogs as jest.Mock).mockResolvedValue({
			status: "success",
			result: {
				applicationStatus: "manually_approved",
				results: [{ module: "ID Card Verification", apiResponse: { result: {} } }],
			},
		})

		const result = await applyDedupeOutcomeFromKyc(kycLogs, {
			...baseArgs,
			logsRetryDelaysMs: [0, 0, 0],
		})

		expect(result).toEqual({ kind: "none", reason: "no_dedupe_module" })
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
	})
})
