import { db } from "@/common/database/database.client"
import { expireIdentityIfNeeded } from "@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed"
import { isKycBypassed } from "@/modules/v1/auth-profile/lib/kyc-bypass"

import { isGuestIdentityVerified, isProfileIdentityVerified } from "./guest-identity-verified"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return { clientProfiles: table, enpProfiles: table, hypervergeTransactions: table }
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@/modules/v1/auth-profile/lib/kyc-bypass", () => ({
	isKycBypassed: jest.fn(),
}))

jest.mock("@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed", () => ({
	expireIdentityIfNeeded: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockKycBypassed = isKycBypassed as jest.Mock
const mockExpire = expireIdentityIfNeeded as jest.Mock

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("isGuestIdentityVerified", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
		mockKycBypassed.mockReset().mockResolvedValue(false)
		mockExpire.mockReset().mockResolvedValue(false)
	})

	it("accepts a successful HyperVerge transaction", async () => {
		mockSelectLimitOnce([{ id: "hv-1" }])
		await expect(isGuestIdentityVerified("user-1")).resolves.toBe(true)
	})

	it("accepts a kyc_bypass account with no HyperVerge row", async () => {
		mockSelectLimitOnce([])
		mockKycBypassed.mockResolvedValue(true)
		await expect(isGuestIdentityVerified("user-1")).resolves.toBe(true)
	})

	it("accepts a verified client profile with no HyperVerge row", async () => {
		mockSelectLimitOnce([])
		mockSelectLimitOnce([])
		mockSelectLimitOnce([{ identityStatus: "verified" }])
		await expect(isGuestIdentityVerified("user-1")).resolves.toBe(true)
		expect(mockExpire).toHaveBeenCalledWith("user-1")
	})

	it("accepts a verified ENP profile with no HyperVerge row", async () => {
		mockSelectLimitOnce([])
		mockSelectLimitOnce([{ identityStatus: "verified" }])
		mockSelectLimitOnce([])
		await expect(isGuestIdentityVerified("user-1")).resolves.toBe(true)
	})

	it("refuses an unverified account with no HyperVerge row and no bypass", async () => {
		mockSelectLimitOnce([])
		mockSelectLimitOnce([{ identityStatus: "unverified" }])
		mockSelectLimitOnce([{ identityStatus: "pending" }])
		await expect(isGuestIdentityVerified("user-1")).resolves.toBe(false)
	})
})

describe("isProfileIdentityVerified", () => {
	it("is true when either profile is verified", () => {
		expect(isProfileIdentityVerified(undefined, { identityStatus: "verified" })).toBe(true)
		expect(isProfileIdentityVerified({ identityStatus: "verified" }, undefined)).toBe(true)
		expect(isProfileIdentityVerified({ identityStatus: "unverified" }, undefined)).toBe(false)
		expect(isProfileIdentityVerified(undefined, undefined)).toBe(false)
	})
})
