import { db } from "@/common/database/database.client"

import { resolveGlobalCapabilities } from "./global-capabilities"

jest.mock("@repo/db/schema", () => ({
	globalProfileEnpStatuses: {
		globalProfileId: "enpGlobalProfileId",
		status: "enpStatus",
		certificateStatus: "certificateStatus",
		certifiedAt: "certifiedAt",
	},
	globalProfileIdentityStatuses: {
		globalProfileId: "identityGlobalProfileId",
		identityStatus: "identityStatus",
		kycBypass: "kycBypass",
		livenessBypass: "livenessBypass",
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

function mockGlobalCapabilityRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const leftJoinSecond = jest.fn().mockReturnValue({ where })
	const leftJoinFirst = jest.fn().mockReturnValue({ leftJoin: leftJoinSecond })
	const from = jest.fn().mockReturnValue({ leftJoin: leftJoinFirst })
	;(db.select as jest.Mock).mockReturnValue({ from })
}

describe("resolveGlobalCapabilities", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns inactive defaults when no global capability rows exist", async () => {
		mockGlobalCapabilityRows([])

		await expect(resolveGlobalCapabilities("user-1")).resolves.toEqual({
			identityStatus: "unverified",
			enpStatus: "none",
			kycBypass: false,
			livenessBypass: false,
		})
	})

	it("returns verified identity and active ENP status from the global profile", async () => {
		mockGlobalCapabilityRows([
			{
				identityStatus: "verified",
				enpStatus: "active",
				kycBypass: false,
				livenessBypass: true,
			},
		])

		await expect(resolveGlobalCapabilities("user-1")).resolves.toEqual({
			identityStatus: "verified",
			enpStatus: "active",
			kycBypass: false,
			livenessBypass: true,
		})
	})

	it("treats KYC bypass as verified identity", async () => {
		mockGlobalCapabilityRows([
			{
				identityStatus: "pending",
				enpStatus: "none",
				kycBypass: true,
				livenessBypass: false,
			},
		])

		await expect(resolveGlobalCapabilities("user-1")).resolves.toMatchObject({
			identityStatus: "verified",
			kycBypass: true,
			livenessBypass: false,
		})
	})
})
