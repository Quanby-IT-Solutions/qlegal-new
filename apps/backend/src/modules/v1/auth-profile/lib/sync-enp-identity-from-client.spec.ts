import {
	enpIdentitySeedFromClient,
	isIdentityVerificationStillEffective,
	syncEnpIdentityFromClientIfNeeded,
} from "./sync-enp-identity-from-client"

import { globalProfileIdentityStatuses } from "@repo/db/schema"
import { db } from "@/common/database/database.client"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
	users: { id: "id", globalProfileId: "globalProfileId", platformId: "platformId" },
	globalProfileIdentityStatuses: { globalProfileId: "globalProfileId" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/config/env.config", () => ({
	env: {},
}))

describe("sync ENP identity from client KYC", () => {
	const now = new Date("2026-08-10T00:00:00.000Z")
	const dbMock = db as unknown as {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
	}

	beforeEach(() => {
		jest.clearAllMocks()
	})

	function selectRows(rows: unknown[]) {
		const limit = jest.fn().mockResolvedValue(rows)
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		return { from }
	}

	it("treats recent verified client KYC as still effective", () => {
		expect(
			isIdentityVerificationStillEffective(
				{
					identityStatus: "verified",
					identityVerifiedAt: new Date("2026-08-07T14:44:52.000Z"),
					identityLastExpiredAt: null,
					governmentIdValidUntil: null,
					governmentIdType: "Philippine National ID",
					governmentIdExpiryKind: "none",
					governmentIdExpiryNoticeDismissals: [],
					governmentIdExpiryNoticeSnoozeUntil: null,
					latestHypervergeTxnId: "txn-1",
				},
				now
			)
		).toBe(true)
	})

	it("seeds ENP identity from a still-valid client KYC", () => {
		const verifiedAt = new Date("2026-08-07T14:44:52.000Z")
		expect(
			enpIdentitySeedFromClient(
				{
					identityStatus: "verified",
					identityVerifiedAt: verifiedAt,
					identityLastExpiredAt: null,
					governmentIdValidUntil: null,
					governmentIdType: "Philippine National ID",
					governmentIdExpiryKind: "none",
					governmentIdExpiryNoticeDismissals: [],
					governmentIdExpiryNoticeSnoozeUntil: null,
					latestHypervergeTxnId: "txn-1",
				},
				now
			)
		).toEqual({
			identityStatus: "verified",
			identityVerifiedAt: verifiedAt,
			identityLastExpiredAt: null,
			identityReverifyReason: null,
			governmentIdValidUntil: null,
			governmentIdType: "Philippine National ID",
			governmentIdExpiryKind: "none",
			latestHypervergeTxnId: "txn-1",
			hypervergeDedupeEnrolledAt: null,
			hypervergeDedupeUid: null,
		})
	})

	it("seeds a dedupe-enrolled client KYC regardless of age and carries the enrolment", () => {
		const verifiedAt = new Date("2026-01-01T00:00:00.000Z")
		const enrolledAt = new Date("2026-01-01T00:00:00.000Z")
		expect(
			enpIdentitySeedFromClient(
				{
					identityStatus: "verified",
					identityVerifiedAt: verifiedAt,
					identityLastExpiredAt: null,
					governmentIdValidUntil: null,
					governmentIdType: "Philippine National ID",
					governmentIdExpiryKind: "none",
					governmentIdExpiryNoticeDismissals: [],
					governmentIdExpiryNoticeSnoozeUntil: null,
					latestHypervergeTxnId: "txn-1",
					hypervergeDedupeEnrolledAt: enrolledAt,
					hypervergeDedupeUid: "KYC_TXN_1",
				},
				now
			)
		).toMatchObject({
			identityStatus: "verified",
			hypervergeDedupeEnrolledAt: enrolledAt,
			hypervergeDedupeUid: "KYC_TXN_1",
		})
	})

	it("does not seed when client KYC is missing or not verified", () => {
		expect(enpIdentitySeedFromClient(null, now)).toBeNull()
		expect(
			enpIdentitySeedFromClient(
				{
					identityStatus: "pending",
					identityVerifiedAt: null,
					identityLastExpiredAt: null,
					governmentIdValidUntil: null,
					governmentIdType: null,
					governmentIdExpiryKind: "unknown",
					governmentIdExpiryNoticeDismissals: [],
					governmentIdExpiryNoticeSnoozeUntil: null,
					latestHypervergeTxnId: null,
				},
				now
			)
		).toBeNull()
	})

	it("projects a valid client KYC sync into the global identity status", async () => {
		const verifiedAt = new Date("2026-08-07T14:44:52.000Z")
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		const updateSet = jest.fn().mockReturnValue({ where: updateWhere })
		const insertConflict = jest.fn().mockResolvedValue(undefined)
		const insertValues = jest.fn().mockReturnValue({ onConflictDoUpdate: insertConflict })

		dbMock.select
			.mockReturnValueOnce(
				selectRows([{ userId: "u1", identityStatus: "pending", identityVerifiedAt: null }])
			)
			.mockReturnValueOnce(
				selectRows([
					{
						userId: "u1",
						identityStatus: "verified",
						identityVerifiedAt: verifiedAt,
						identityLastExpiredAt: null,
						governmentIdValidUntil: null,
						governmentIdType: "Philippine National ID",
						governmentIdExpiryKind: "none",
						governmentIdExpiryNoticeDismissals: [],
						governmentIdExpiryNoticeSnoozeUntil: null,
						latestHypervergeTxnId: "txn-1",
						hypervergeDedupeEnrolledAt: null,
						hypervergeDedupeUid: null,
					},
				])
			)
			.mockReturnValueOnce(selectRows([{ globalProfileId: "global-profile-1", platformId: "qlegal" }]))
		dbMock.update.mockReturnValue({ set: updateSet })
		dbMock.insert.mockReturnValue({ values: insertValues })

		await expect(syncEnpIdentityFromClientIfNeeded("u1")).resolves.toBe(true)

		expect(dbMock.insert).toHaveBeenCalledWith(globalProfileIdentityStatuses)
		expect(insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				globalProfileId: "global-profile-1",
				identityStatus: "verified",
				identityVerifiedAt: verifiedAt,
				sourcePlatformId: "qlegal",
				sourceUserId: "u1",
			})
		)
		expect(insertConflict).toHaveBeenCalled()
	})
})
