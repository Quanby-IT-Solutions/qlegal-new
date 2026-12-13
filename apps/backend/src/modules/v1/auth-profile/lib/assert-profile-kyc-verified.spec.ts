import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	assertPlatformEntryKycVerified,
	assertProfileKycVerified,
} from "./assert-profile-kyc-verified"
import { expireIdentityIfNeeded } from "./expire-enp-identity-if-needed"

const mutableEnv = env as {
	NODE_ENV: string
	SESSION_DEV_RELAX_IDENTITY: string | undefined
	SESSION_DEV_RELAX_CLIENT_HYPERVERGE: string | undefined
}

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
	users: { id: "id", platformRole: "platformRole" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		SESSION_DEV_RELAX_IDENTITY: undefined as string | undefined,
		SESSION_DEV_RELAX_CLIENT_HYPERVERGE: undefined as string | undefined,
	},
}))

jest.mock("@/modules/v1/auth-profile/lib/kyc-bypass", () => ({
	isKycBypassed: jest.fn(async () => false),
}))

jest.mock("./expire-enp-identity-if-needed", () => ({
	expireIdentityIfNeeded: jest.fn(async () => false),
}))

const mockExpireIdentityIfNeeded = expireIdentityIfNeeded as jest.Mock

function mockSelectLimit(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
}

function mockEnpThenClient(enpRows: unknown[], clientRows: unknown[]) {
	const enpLimit = jest.fn().mockResolvedValue(enpRows)
	const clientLimit = jest.fn().mockResolvedValue(clientRows)
	const enpWhere = jest.fn().mockReturnValue({ limit: enpLimit })
	const clientWhere = jest.fn().mockReturnValue({ limit: clientLimit })
	let call = 0
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: jest.fn().mockImplementation(() => {
			call += 1
			if (call === 1) return { where: enpWhere }
			return { where: clientWhere }
		}),
	}))
}

function mockUserRoleThenEnpClient(
	platformRole: string,
	enpRows: unknown[],
	clientRows: unknown[]
) {
	let call = 0
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: jest.fn().mockImplementation(() => {
			call += 1
			const limit = jest
				.fn()
				.mockResolvedValue(call === 1 ? [{ platformRole }] : call === 2 ? enpRows : clientRows)
			return { where: jest.fn().mockReturnValue({ limit }) }
		}),
	}))
}

describe("assertProfileKycVerified", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockExpireIdentityIfNeeded.mockResolvedValue(false)
		mutableEnv.NODE_ENV = "test"
		mutableEnv.SESSION_DEV_RELAX_IDENTITY = undefined
		mutableEnv.SESSION_DEV_RELAX_CLIENT_HYPERVERGE = undefined
	})

	it("bypasses checks when SESSION_DEV_RELAX_IDENTITY is enabled in development", async () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.SESSION_DEV_RELAX_IDENTITY = "true"

		await expect(assertProfileKycVerified("user-1", "enp")).resolves.toEqual({ ok: true })
		expect(db.select).not.toHaveBeenCalled()
		expect(mockExpireIdentityIfNeeded).not.toHaveBeenCalled()
	})

	it("bypasses client checks when SESSION_DEV_RELAX_CLIENT_HYPERVERGE is enabled", async () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.SESSION_DEV_RELAX_CLIENT_HYPERVERGE = "true"

		await expect(assertProfileKycVerified("user-1", "client")).resolves.toEqual({ ok: true })
		expect(db.select).not.toHaveBeenCalled()
		expect(mockExpireIdentityIfNeeded).not.toHaveBeenCalled()
	})

	it("does not bypass ENP checks for SESSION_DEV_RELAX_CLIENT_HYPERVERGE alone", async () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.SESSION_DEV_RELAX_CLIENT_HYPERVERGE = "true"
		mockSelectLimit([{ identityStatus: "verified" }])

		await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({ ok: true })
		expect(db.select).toHaveBeenCalled()
	})

	describe("enp role", () => {
		it("returns failure when ENP profile is missing", async () => {
			mockSelectLimit([])

			await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({
				ok: false,
				detail: "ENP profile is required.",
			})
		})

		it("returns meeting copy when identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "pending" }])

			await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before starting this session.",
			})
		})

		it("returns booking copy when context is booking and identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("enp-1", "enp", "booking")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before starting a session.",
			})
		})

		it("returns ok when identityStatus is verified", async () => {
			mockSelectLimit([{ identityStatus: "verified" }])

			await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({ ok: true })
			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("enp-1")
		})

		it("rejects with first-signin copy after expiry flips stale verified to unverified", async () => {
			mockExpireIdentityIfNeeded.mockResolvedValue(true)
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before starting this session.",
			})
			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("enp-1")
			expect(mockExpireIdentityIfNeeded.mock.invocationCallOrder[0]).toBeLessThan(
				(db.select as jest.Mock).mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
			)
		})
	})

	describe("client role", () => {
		it("returns failure when client profile is missing", async () => {
			mockSelectLimit([])

			await expect(assertProfileKycVerified("client-1", "client")).resolves.toEqual({
				ok: false,
				detail: "Client profile is required.",
			})
		})

		it("returns meeting copy when identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "failed" }])

			await expect(assertProfileKycVerified("client-1", "client")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before joining this meeting.",
			})
		})

		it("returns booking copy when context is booking and identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "pending" }])

			await expect(assertProfileKycVerified("client-1", "client", "booking")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before booking an appointment.",
			})
		})

		it("rejects booking with first-signin copy after expiry", async () => {
			mockExpireIdentityIfNeeded.mockResolvedValue(true)
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("client-1", "client", "booking")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before booking an appointment.",
			})
			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("client-1")
		})

		it("returns ok when identityStatus is verified", async () => {
			mockSelectLimit([{ identityStatus: "verified" }])

			await expect(assertProfileKycVerified("client-1", "client", "meeting")).resolves.toEqual({
				ok: true,
			})
		})

		it("returns applyEnp copy when identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("client-1", "client", "applyEnp")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before applying as an ENP.",
			})
		})

		it("accepts a still-valid ENP identity when joining a meeting as client", async () => {
			const verifiedAt = new Date("2026-10-20T10:00:00.000Z")
			let call = 0
			;(db.select as jest.Mock).mockImplementation(() => ({
				from: jest.fn().mockImplementation(() => {
					call += 1
					const limit = jest.fn().mockResolvedValue(
						call === 1
							? [{ identityStatus: "unverified", identityVerifiedAt: null }]
							: [
									{
										identityStatus: "verified",
										identityVerifiedAt: verifiedAt,
										governmentIdValidUntil: null,
										governmentIdExpiryNoticeDismissals: [],
										governmentIdExpiryNoticeSnoozeUntil: null,
									},
								]
					)
					return { where: jest.fn().mockReturnValue({ limit }) }
				}),
			}))

			await expect(assertProfileKycVerified("dual-1", "client", "meeting")).resolves.toEqual({
				ok: true,
			})
		})

		it("accepts a still-valid ENP identity when booking as client", async () => {
			const verifiedAt = new Date("2026-10-20T10:00:00.000Z")
			let call = 0
			;(db.select as jest.Mock).mockImplementation(() => ({
				from: jest.fn().mockImplementation(() => {
					call += 1
					const limit = jest.fn().mockResolvedValue(
						call === 1
							? [{ identityStatus: "unverified", identityVerifiedAt: null }]
							: [
									{
										identityStatus: "verified",
										identityVerifiedAt: verifiedAt,
										governmentIdValidUntil: null,
										governmentIdExpiryNoticeDismissals: [],
										governmentIdExpiryNoticeSnoozeUntil: null,
									},
								]
					)
					return { where: jest.fn().mockReturnValue({ limit }) }
				}),
			}))

			await expect(assertProfileKycVerified("dual-1", "client", "booking")).resolves.toEqual({
				ok: true,
			})
		})

		it("does not accept ENP identity for applyEnp when client is unverified", async () => {
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("dual-1", "client", "applyEnp")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before applying as an ENP.",
			})
			// Only the client profile is queried; no ENP fallback for applyEnp.
			expect(db.select).toHaveBeenCalledTimes(1)
		})

		it("rejects meeting when client and ENP are both unverified", async () => {
			let call = 0
			;(db.select as jest.Mock).mockImplementation(() => ({
				from: jest.fn().mockImplementation(() => {
					call += 1
					const limit = jest
						.fn()
						.mockResolvedValue([{ identityStatus: "unverified", identityVerifiedAt: null }])
					return { where: jest.fn().mockReturnValue({ limit }) }
				}),
			}))

			await expect(assertProfileKycVerified("dual-1", "client", "meeting")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before joining this meeting.",
			})
		})
	})
})

describe("assertPlatformEntryKycVerified", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockExpireIdentityIfNeeded.mockResolvedValue(false)
		mutableEnv.NODE_ENV = "test"
		mutableEnv.SESSION_DEV_RELAX_IDENTITY = undefined
	})

	it("bypasses checks when SESSION_DEV_RELAX_IDENTITY is enabled in development", async () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.SESSION_DEV_RELAX_IDENTITY = "true"

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns ok when client profile is verified", async () => {
		mockUserRoleThenEnpClient("none", [], [{ identityStatus: "verified" }])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("returns ok when ENP profile is verified", async () => {
		mockUserRoleThenEnpClient("none", [{ identityStatus: "verified" }], [])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("returns platform entry detail when neither profile is verified", async () => {
		mockUserRoleThenEnpClient("none", [], [{ identityStatus: "pending" }])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({
			ok: false,
			detail: "Complete identity verification before entering the platform.",
		})
	})

	it("bypasses KYC for sub_org_admin role", async () => {
		mockUserRoleThenEnpClient("sub_org_admin", [], [])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("bypasses KYC for admin role", async () => {
		mockUserRoleThenEnpClient("admin", [], [])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("bypasses KYC for maxwell (Operations Admin), even with an unverified client profile", async () => {
		mockUserRoleThenEnpClient("maxwell", [], [{ identityStatus: "pending" }])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})
})
