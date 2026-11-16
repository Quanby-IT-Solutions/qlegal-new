import {
	enpIdentitySeedFromClient,
	isIdentityVerificationStillEffective,
} from "./sync-enp-identity-from-client"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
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

	it("does not treat a verified dateless ID as a never-expiring pass", () => {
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
		).toBe(false)
	})

	it("treats an explicitly approved dateless ID as still effective", () => {
		expect(
			isIdentityVerificationStillEffective(
				{
					identityStatus: "verified",
					identityVerifiedAt: new Date("2026-08-07T14:44:52.000Z"),
					identityLastExpiredAt: null,
					governmentIdValidUntil: null,
					governmentIdType: "Philippine National ID",
					governmentIdExpiryKind: "none",
					governmentIdReviewStatus: "approved",
					governmentIdExpiryNoticeDismissals: [],
					governmentIdExpiryNoticeSnoozeUntil: null,
					latestHypervergeTxnId: "txn-1",
				},
				now
			)
		).toBe(true)
	})

	it("seeds ENP identity from a still-valid dated client KYC", () => {
		const verifiedAt = new Date("2026-08-07T14:44:52.000Z")
		expect(
			enpIdentitySeedFromClient(
				{
					identityStatus: "verified",
					identityVerifiedAt: verifiedAt,
					identityLastExpiredAt: null,
					governmentIdValidUntil: new Date("2031-06-01T12:00:00.000Z"),
					governmentIdType: "LTO Driver's License",
					governmentIdExpiryKind: "dated",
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
			governmentIdValidUntil: new Date("2031-06-01T12:00:00.000Z"),
			governmentIdType: "LTO Driver's License",
			governmentIdExpiryKind: "dated",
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
					governmentIdValidUntil: new Date("2031-06-01T12:00:00.000Z"),
					governmentIdType: "LTO Driver's License",
					governmentIdExpiryKind: "dated",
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
})
