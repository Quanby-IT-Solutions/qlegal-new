import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { and, eq } from "drizzle-orm"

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
	enpProfiles: { userId: "userId", platformId: "platformId" },
	clientProfiles: { userId: "userId", platformId: "platformId" },
	globalProfileIdentityStatuses: {
		globalProfileId: "globalIdentityGlobalProfileId",
		identityStatus: "globalIdentityStatus",
		kycBypass: "globalKycBypass",
	},
	users: { id: "userId", globalProfileId: "userGlobalProfileId" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...args: unknown[]) => ["and", ...args]),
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
	const globalLimit = jest.fn().mockResolvedValue([])
	const where = jest.fn().mockReturnValue({ limit })
	const globalWhere = jest.fn().mockReturnValue({ limit: globalLimit })
	const leftJoin = jest.fn().mockReturnValue({ where: globalWhere })
	let call = 0
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: jest.fn().mockImplementation(() => {
			call += 1
			if (call === 1) return { where }
			return { leftJoin }
		}),
	}))
}

function mockProfileThenGlobalIdentity(profileRows: unknown[], globalRows: unknown[]) {
	const globalLimit = jest.fn().mockResolvedValue(globalRows)
	const profileLimit = jest.fn().mockResolvedValue(profileRows)
	const globalWhere = jest.fn().mockReturnValue({ limit: globalLimit })
	const profileWhere = jest.fn().mockReturnValue({ limit: profileLimit })
	const leftJoin = jest.fn().mockReturnValue({ where: globalWhere })
	let call = 0
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: jest.fn().mockImplementation(() => {
			call += 1
			if (call === 1) return { where: profileWhere }
			return { leftJoin }
		}),
	}))
	return { leftJoin }
}

function mockEnpThenClient(enpRows: unknown[], clientRows: unknown[]) {
	const enpLimit = jest.fn().mockResolvedValue(enpRows)
	const clientLimit = jest.fn().mockResolvedValue(clientRows)
	const globalLimit = jest.fn().mockResolvedValue([])
	const enpWhere = jest.fn().mockReturnValue({ limit: enpLimit })
	const clientWhere = jest.fn().mockReturnValue({ limit: clientLimit })
	const globalWhere = jest.fn().mockReturnValue({ limit: globalLimit })
	const leftJoin = jest.fn().mockReturnValue({ where: globalWhere })
	let call = 0
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: jest.fn().mockImplementation(() => {
			call += 1
			if (call === 1) return { where: enpWhere }
			if (call === 2) return { where: clientWhere }
			return { leftJoin }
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
			mockProfileThenGlobalIdentity([{ identityStatus: "verified" }], [])

			await expect(assertProfileKycVerified("enp-1", "enp")).resolves.toEqual({ ok: true })
			expect(mockExpireIdentityIfNeeded).toHaveBeenCalledWith("enp-1")
		})

		it("returns ok when ENP platform profile exists and global identity is verified", async () => {
			mockProfileThenGlobalIdentity(
				[{ identityStatus: "pending" }],
				[{ identityStatus: "verified", kycBypass: false }]
			)

			await expect(assertProfileKycVerified("enp-1", "enp", "meeting", "notarioph")).resolves.toEqual({
				ok: true,
			})
		})

		it("scopes ENP profile checks to platform when provided", async () => {
			mockSelectLimit([{ identityStatus: "verified" }])

			await expect(assertProfileKycVerified("enp-1", "enp", "booking", "notarioph")).resolves.toEqual({
				ok: true,
			})
			expect(eq).toHaveBeenCalledWith("platformId", "notarioph")
			expect(and).toHaveBeenCalled()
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
			mockProfileThenGlobalIdentity([{ identityStatus: "verified" }], [])

			await expect(assertProfileKycVerified("client-1", "client", "meeting")).resolves.toEqual({
				ok: true,
			})
		})

		it("returns ok when client platform profile exists and global identity is verified", async () => {
			mockProfileThenGlobalIdentity(
				[{ identityStatus: "pending" }],
				[{ identityStatus: "verified", kycBypass: false }]
			)

			await expect(
				assertProfileKycVerified("client-1", "client", "booking", "notarioph")
			).resolves.toEqual({
				ok: true,
			})
		})

		it("scopes client profile checks to platform when provided", async () => {
			mockSelectLimit([{ identityStatus: "verified" }])

			await expect(
				assertProfileKycVerified("client-1", "client", "booking", "notarioph")
			).resolves.toEqual({
				ok: true,
			})
			expect(eq).toHaveBeenCalledWith("platformId", "notarioph")
			expect(and).toHaveBeenCalled()
		})

		it("returns applyEnp copy when identity is not verified", async () => {
			mockSelectLimit([{ identityStatus: "unverified" }])

			await expect(assertProfileKycVerified("client-1", "client", "applyEnp")).resolves.toEqual({
				ok: false,
				detail: "Complete identity verification on your Profile before applying as an ENP.",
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
		mockEnpThenClient([], [{ identityStatus: "verified" }])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("returns ok when ENP profile is verified", async () => {
		mockEnpThenClient([{ identityStatus: "verified" }], [])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({ ok: true })
	})

	it("returns platform entry detail when neither profile is verified", async () => {
		mockEnpThenClient([], [{ identityStatus: "pending" }])

		await expect(assertPlatformEntryKycVerified("user-1")).resolves.toEqual({
			ok: false,
			detail: "Complete identity verification before entering the platform.",
		})
	})
})
