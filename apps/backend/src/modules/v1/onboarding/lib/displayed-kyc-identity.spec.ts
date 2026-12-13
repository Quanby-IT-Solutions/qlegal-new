import type { clientProfiles, enpProfiles } from "@repo/db/schema"

import {
	healDisplayedIdentityFromSiblingReview,
	isKycAwaitingHypervergeDecision,
	KYC_AWAITING_REVIEW_MESSAGE,
	persistDisplayedKycIdentity,
	selectDisplayedKycIdentity,
} from "./displayed-kyc-identity"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

type EnpRow = typeof enpProfiles.$inferSelect
type ClientRow = typeof clientProfiles.$inferSelect

function enp(overrides: Partial<EnpRow> = {}): EnpRow {
	return {
		userId: "u1",
		firstName: "Ada",
		lastName: "Lovelace",
		phoneE164: "+639171234567",
		courseCompletedAt: new Date("2026-01-15T00:00:00.000Z"),
		certificateStatus: "certified",
		commissionCertificateStatus: "pending",
		identityStatus: "pending",
		identityVerifiedAt: null,
		identityReviewReason: null,
		identityReviewMatchedUid: null,
		latestHypervergeTxnId: "txn-1",
		...overrides,
	} as EnpRow
}

function client(overrides: Partial<ClientRow> = {}): ClientRow {
	return {
		userId: "u1",
		identityStatus: "unverified",
		identityVerifiedAt: null,
		identityReviewReason: null,
		identityReviewMatchedUid: null,
		latestHypervergeTxnId: null,
		...overrides,
	} as ClientRow
}

describe("selectDisplayedKycIdentity", () => {
	it("uses the client row while ENP certification is unfinished", () => {
		const target = selectDisplayedKycIdentity(
			"none",
			enp({ courseCompletedAt: null, certificateStatus: "none", phoneE164: null }),
			client()
		)
		expect(target?.kind).toBe("client")
	})

	it("uses the ENP row once the effective role is enp", () => {
		const target = selectDisplayedKycIdentity(
			"none",
			enp({ commissionCertificateStatus: "approved" }),
			client()
		)
		expect(target?.kind).toBe("enp")
	})

	it("uses whichever profile exists on its own", () => {
		expect(selectDisplayedKycIdentity("none", undefined, client())?.kind).toBe("client")
		expect(selectDisplayedKycIdentity("none", enp(), undefined)?.kind).toBe("enp")
		expect(selectDisplayedKycIdentity("none", undefined, undefined)).toBeNull()
	})
})

describe("isKycAwaitingHypervergeDecision", () => {
	it("accepts needs_review and success, and ignores a missing HyperVerge transaction", () => {
		expect(isKycAwaitingHypervergeDecision({ status: "needs_review", rawResponseJson: {} })).toBe(
			true
		)
		expect(isKycAwaitingHypervergeDecision({ status: "success", rawResponseJson: {} })).toBe(true)
		expect(isKycAwaitingHypervergeDecision({ status: "started", rawResponseJson: {} })).toBe(false)
		expect(
			isKycAwaitingHypervergeDecision({
				status: "needs_review",
				rawResponseJson: { lastReconcileSkip: "transaction_not_found" },
			})
		).toBe(false)
		expect(isKycAwaitingHypervergeDecision(undefined)).toBe(false)
	})
})

describe("healDisplayedIdentityFromSiblingReview", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.update.mockReturnValue({
			set: () => ({ where: async () => undefined }),
		})
	})

	it("copies a live ENP review onto the unverified client profile the screen shows", async () => {
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [{ status: "needs_review", rawResponseJson: {} }],
				}),
			}),
		})

		const healed = await healDisplayedIdentityFromSiblingReview({
			userId: "u1",
			platformRole: "none",
			enp: enp({ courseCompletedAt: null, certificateStatus: "none", phoneE164: null }),
			client: client(),
		})

		expect(healed.displayed?.identityStatus).toBe("pending")
		expect(healed.displayed?.latestHypervergeTxnId).toBe("txn-1")
		expect(healed.client?.identityStatus).toBe("pending")
		expect(mockDb.update).toHaveBeenCalledWith(
			expect.objectContaining({ userId: expect.anything() })
		)
	})

	it("does not treat a new ENP pending default with no transaction as a review", async () => {
		const healed = await healDisplayedIdentityFromSiblingReview({
			userId: "u1",
			platformRole: "none",
			enp: enp({
				courseCompletedAt: null,
				certificateStatus: "none",
				phoneE164: null,
				latestHypervergeTxnId: null,
			}),
			client: client(),
		})

		expect(healed.displayed?.identityStatus).toBe("unverified")
		expect(mockDb.select).not.toHaveBeenCalled()
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("leaves the client unverified when HyperVerge no longer has the transaction", async () => {
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [
						{
							status: "needs_review",
							rawResponseJson: { lastReconcileSkip: "transaction_not_found" },
						},
					],
				}),
			}),
		})

		const healed = await healDisplayedIdentityFromSiblingReview({
			userId: "u1",
			platformRole: "none",
			enp: enp({ courseCompletedAt: null, certificateStatus: "none", phoneE164: null }),
			client: client(),
		})

		expect(healed.client?.identityStatus).toBe("unverified")
		expect(mockDb.update).not.toHaveBeenCalled()
	})
})

describe("persistDisplayedKycIdentity", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}
	const updates: Array<{ patch: Record<string, unknown> }> = []

	beforeEach(() => {
		jest.clearAllMocks()
		updates.length = 0
		mockDb.update.mockImplementation(() => ({
			set: (patch: Record<string, unknown>) => ({
				where: async () => {
					updates.push({ patch })
				},
			}),
		}))
	})

	it("mirrors ENP verified onto an unverified client even when txn ids differ", async () => {
		const now = new Date("2026-12-13T10:00:00.000Z")
		await persistDisplayedKycIdentity(
			{ kind: "enp", row: enp({ latestHypervergeTxnId: "txn-new" }) },
			"u1",
			"txn-new",
			{
				identityStatus: "verified",
				identityVerifiedAt: now,
				latestHypervergeTxnId: "txn-new",
				governmentIdType: "phl_dl",
				updatedAt: now,
			},
			client({ identityStatus: "unverified", latestHypervergeTxnId: null }),
			mockDb
		)

		expect(updates).toHaveLength(2)
		expect(updates[0]?.patch).toMatchObject({ identityStatus: "verified", latestHypervergeTxnId: "txn-new" })
		expect(updates[1]?.patch).toMatchObject({
			identityStatus: "verified",
			latestHypervergeTxnId: "txn-new",
			governmentIdType: "phl_dl",
		})
		expect(updates[1]?.patch).not.toHaveProperty("retakeCount")
	})

	it("does not mirror ENP verified onto an already-verified client when txn differs", async () => {
		const now = new Date("2026-12-13T10:00:00.000Z")
		await persistDisplayedKycIdentity(
			{ kind: "enp", row: enp({ latestHypervergeTxnId: "txn-new" }) },
			"u1",
			"txn-new",
			{
				identityStatus: "verified",
				identityVerifiedAt: now,
				latestHypervergeTxnId: "txn-new",
				updatedAt: now,
			},
			client({ identityStatus: "verified", latestHypervergeTxnId: "txn-old" }),
			mockDb
		)

		expect(updates).toHaveLength(1)
		expect(updates[0]?.patch).toMatchObject({ identityStatus: "verified" })
	})

	it("still mirrors when the sibling already points at the same txn", async () => {
		const now = new Date("2026-12-13T10:00:00.000Z")
		await persistDisplayedKycIdentity(
			{ kind: "enp", row: enp({ latestHypervergeTxnId: "txn-1" }) },
			"u1",
			"txn-1",
			{
				identityStatus: "failed",
				identityVerifiedAt: null,
				latestHypervergeTxnId: "txn-1",
				updatedAt: now,
				retakeCount: 2,
			},
			client({ identityStatus: "pending", latestHypervergeTxnId: "txn-1" }),
			mockDb
		)

		expect(updates).toHaveLength(2)
		expect(updates[1]?.patch).toMatchObject({ identityStatus: "failed" })
		expect(updates[1]?.patch).not.toHaveProperty("retakeCount")
	})
})

describe("KYC_AWAITING_REVIEW_MESSAGE", () => {
	it("matches the conflict the terms card must treat as in progress", () => {
		expect(KYC_AWAITING_REVIEW_MESSAGE).toBe(
			"Your identity verification is being reviewed. You can start a new verification once the review is complete."
		)
	})
})
