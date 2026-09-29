import type { DedupeOutcome } from "@/services/hyperverge/hyperverge-dedupe-faceauth"
import type { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"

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
	...overrides,
})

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
})
