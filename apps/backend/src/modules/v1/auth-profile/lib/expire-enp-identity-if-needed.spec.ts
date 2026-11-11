import { db } from "@/common/database/database.client"

import {
	expireIdentityIfNeeded,
	expireStaleVerifiedIdentities,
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
	lt: jest.fn((...args: unknown[]) => args),
}))

jest.mock("./kyc-bypass", () => ({
	isKycBypassed: jest.fn(async () => false),
}))

jest.mock("./government-id-expiry-validation", () => ({
	deriveGovernmentIdValidation: jest.fn(() => ({ blocked: false })),
	governmentIdValidationInputFromProfile: (row: unknown) => row,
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

	it("keeps a non-enrolled identity verified long ago when the government ID is valid", async () => {
		queueSelects([[verifiedProfile(daysAgo(400))], [verifiedProfile(daysAgo(400))]])

		await expect(expireIdentityIfNeeded("user-1")).resolves.toBe(false)
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("expires both ENP and client when the government ID is expired", async () => {
		mockGovValidation.mockReturnValue({ blocked: true, lapseIdentity: true })
		queueSelects([[verifiedProfile(daysAgo(1))], [verifiedProfile(daysAgo(1))]])
		const { set } = mockUpdate()

		await expect(expireIdentityIfNeeded("user-1")).resolves.toBe(true)
		expect(set).toHaveBeenCalledTimes(2)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				identityStatus: "unverified",
				identityVerifiedAt: null,
				identityLastExpiredAt: now,
				identityReverifyReason: null,
			})
		)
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

	it("returns zeros when no verified rows have an expired government ID", async () => {
		queueSelects([[], []])

		await expect(expireStaleVerifiedIdentities(now)).resolves.toEqual({
			scanned: 0,
			expired: 0,
		})
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("expires a candidate with an expired government ID", async () => {
		mockGovValidation.mockReturnValue({ blocked: true, lapseIdentity: true })
		queueSelects([[{ userId: "user-1" }], [], [verifiedProfile(daysAgo(3))], []])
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
