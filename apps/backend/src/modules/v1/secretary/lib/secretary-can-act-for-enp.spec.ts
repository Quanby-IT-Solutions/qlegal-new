import { db } from "@/common/database/database.client"

import { secretaryCanActForEnp } from "./secretary-can-act-for-enp"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "enp_profiles.user_id", subOrgId: "enp_profiles.sub_org_id" },
	secretarySubOrgMemberships: {
		secretaryUserId: "secretary_sub_org_memberships.secretary_user_id",
		subOrgId: "secretary_sub_org_memberships.sub_org_id",
	},
	users: { id: "users.id", deletedAt: "users.deleted_at" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockJoinQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

describe("secretaryCanActForEnp", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns false for blank ids without querying", async () => {
		await expect(secretaryCanActForEnp(" ", "enp-1")).resolves.toBe(false)
		await expect(secretaryCanActForEnp("sec-1", "")).resolves.toBe(false)
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns true when the ENP shares a sub-org with the secretary", async () => {
		mockJoinQuery([{ enpUserId: "enp-1" }])
		await expect(secretaryCanActForEnp("sec-1", "enp-1")).resolves.toBe(true)
	})

	it("returns false when no matching membership exists", async () => {
		mockJoinQuery([])
		await expect(secretaryCanActForEnp("sec-1", "enp-1")).resolves.toBe(false)
	})
})
