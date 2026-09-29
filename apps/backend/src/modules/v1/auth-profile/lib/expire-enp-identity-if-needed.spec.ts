import { db } from "@/common/database/database.client"

import {
	expireClientIdentityIfNeeded,
	expireEnpIdentityIfNeeded,
	expireIdentityIfNeeded,
	expireStaleVerifiedIdentities,
	shouldExpireVerifiedIdentity,
} from "./expire-enp-identity-if-needed"
import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: {
		userId: "enp.userId",
		identityStatus: "enp.identityStatus",
		identityVerifiedAt: "enp.identityVerifiedAt",
		governmentIdValidUntil: "enp.governmentIdValidUntil",
	},
	clientProfiles: {
		userId: "client.userId",
		identityStatus: "client.identityStatus",
		identityVerifiedAt: "client.identityVerifiedAt",
		governmentIdValidUntil: "client.governmentIdValidUntil",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...args: unknown[]) => args),
	eq: jest.fn((...args: unknown[]) => args),
	isNotNull: jest.fn((...args: unknown[]) => args),
	isNull: jest.fn((...args: unknown[]) => args),
	lt: jest.fn((...args: unknown[]) => args),
	lte: jest.fn((...args: unknown[]) => args),
	or: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/config/env.config", () => ({
	env: { KYC_VERIFICATION_VALIDITY_DAYS: 14 },
}))

jest.mock("./government-id-expiry-validation", () => ({
	deriveGovernmentIdValidation: jest.fn(() => ({ blocked: false })),
}))

const mockDb = db as unknown as {
	select: jest.Mock
	update: jest.Mock
}

const mockGovValidation = deriveGovernmentIdValidation as jest.Mock

const now = new Date("2026-08-18T12:00:00.000Z")
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000)

function chainSelect(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				limit: jest.fn().mockResolvedValue(rows),
			}),
		}),
	}
}

function queueSelects(responses: unknown[][]) {
	let index = 0
	mockDb.select.mockImplementation(() => {
		const rows = responses[index] ?? []
		index += 1
		return chainSelect(rows)
	})
}

function mockUpdate() {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockReturnValue({ set })
	return { set, where }
}

function verifiedProfile(identityVerifiedAt: Date | null) {
	return {
		userId: "user-1",
		identityStatus: "verified",
		identityVerifiedAt,
		governmentIdValidUntil: null,
		governmentIdExpiryNoticeDismissals: [],
		governmentIdExpiryNoticeSnoozeUntil: null,
	}
}

describe("shouldExpireVerifiedIdentity", () => {
	it("does not expire verified identity still inside the 14-day window", () => {
		expect(shouldExpireVerifiedIdentity("verified", daysAgo(13), now)).toBe(false)
	})

	it("expires verified identity at or after 14 days", () => {
		expect(shouldExpireVerifiedIdentity("verified", daysAgo(14), now)).toBe(true)
		expect(shouldExpireVerifiedIdentity("verified", daysAgo(15), now)).toBe(true)
	})

	it("expires verified identity with a missing timestamp", () => {
		expect(shouldExpireVerifiedIdentity("verified", null, now)).toBe(true)
	})

	it("does not expire unverified identity", () => {
		expect(shouldExpireVerifiedIdentity("unverified", daysAgo(30), now)).toBe(false)
	})

	it("never time-expires a dedupe-enrolled identity", () => {
		const enrolled = {
			hypervergeDedupeEnrolledAt: daysAgo(200),
			hypervergeDedupeUid: "KYC_TXN_1",
		}
		expect(shouldExpireVerifiedIdentity("verified", daysAgo(200), now, enrolled)).toBe(false)
		expect(shouldExpireVerifiedIdentity("verified", null, now, enrolled)).toBe(false)
	})

	it("keeps the 14-day window when enrolment is incomplete", () => {
		expect(
			shouldExpireVerifiedIdentity("verified", daysAgo(15), now, {
				hypervergeDedupeEnrolledAt: daysAgo(15),
				hypervergeDedupeUid: null,
			})
		).toBe(true)
	})
})

describe("expireEnpIdentityIfNeeded", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		jest.useFakeTimers({ now })
		mockGovValidation.mockReturnValue({ blocked: false })
		mockUpdate()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("does not update when ENP KYC is still within the window", async () => {
		queueSelects([[verifiedProfile(daysAgo(13))]])

		await expect(expireEnpIdentityIfNeeded("user-1")).resolves.toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("marks ENP unverified when age is 14 days or more", async () => {
		queueSelects([[verifiedProfile(daysAgo(14))]])
		const { set } = mockUpdate()

		await expect(expireEnpIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityVerifiedAt: null,
				identityLastExpiredAt: now,
				identityReverifyReason: null,
			})
		)
	})

	it("does not expire a dedupe-enrolled ENP past 14 days", async () => {
		queueSelects([
			[
				{
					...verifiedProfile(daysAgo(60)),
					hypervergeDedupeEnrolledAt: daysAgo(60),
					hypervergeDedupeUid: "KYC_TXN_1",
				},
			],
		])

		await expect(expireEnpIdentityIfNeeded("user-1")).resolves.toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("marks ENP unverified when identityVerifiedAt is null", async () => {
		queueSelects([[verifiedProfile(null)]])
		const { set } = mockUpdate()

		await expect(expireEnpIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityVerifiedAt: null,
				identityLastExpiredAt: now,
			})
		)
	})
})

describe("expireClientIdentityIfNeeded", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		jest.useFakeTimers({ now })
		mockGovValidation.mockReturnValue({ blocked: false })
		mockUpdate()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("does not update when client KYC is still within the window", async () => {
		queueSelects([[verifiedProfile(daysAgo(1))]])

		await expect(expireClientIdentityIfNeeded("user-1")).resolves.toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("marks client unverified when identityVerifiedAt is null", async () => {
		queueSelects([[verifiedProfile(null)]])
		const { set } = mockUpdate()

		await expect(expireClientIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityVerifiedAt: null,
				identityLastExpiredAt: now,
			})
		)
	})

	it("marks client unverified when age is 14 days or more", async () => {
		queueSelects([[verifiedProfile(daysAgo(15))]])
		const { set } = mockUpdate()

		await expect(expireClientIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityLastExpiredAt: now,
			})
		)
	})
})

describe("expireIdentityIfNeeded", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		jest.useFakeTimers({ now })
		mockGovValidation.mockReturnValue({ blocked: false })
		mockUpdate()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("expires both ENP and client when both are stale", async () => {
		queueSelects([
			[verifiedProfile(daysAgo(14))],
			[verifiedProfile(daysAgo(14))],
			[verifiedProfile(daysAgo(14))],
			[verifiedProfile(daysAgo(14))],
		])
		const { set } = mockUpdate()

		await expect(expireIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledTimes(2)
	})
})

describe("expireStaleVerifiedIdentities", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		jest.useFakeTimers({ now })
		mockGovValidation.mockReturnValue({ blocked: false })
		mockUpdate()
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	it("returns zeros when no stale verified rows exist", async () => {
		queueSelects([[], [], [], []])

		await expect(expireStaleVerifiedIdentities(now)).resolves.toEqual({
			scanned: 0,
			expired: 0,
		})
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("expires a stale ENP candidate from the batch", async () => {
		queueSelects([
			[{ userId: "user-1" }],
			[],
			[],
			[],
			[verifiedProfile(daysAgo(15))],
			[],
			[verifiedProfile(daysAgo(15))],
			[],
		])
		const { set } = mockUpdate()

		await expect(expireStaleVerifiedIdentities(now)).resolves.toEqual({
			scanned: 1,
			expired: 1,
		})
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityVerifiedAt: null,
			})
		)
	})
})
