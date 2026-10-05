import { db } from "@/common/database/database.client"

import {
	getSecretaryKind,
	secretaryCanActForEnp,
	secretaryCanViewForEnp,
} from "./secretary-can-act-for-enp"

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "enp_profiles.user_id", subOrgId: "enp_profiles.sub_org_id" },
	secretarySubOrgMemberships: {
		secretaryUserId: "secretary_sub_org_memberships.secretary_user_id",
		subOrgId: "secretary_sub_org_memberships.sub_org_id",
		kind: "secretary_sub_org_memberships.kind",
	},
	users: { id: "users.id", deletedAt: "users.deleted_at" },
}))

jest.mock("drizzle-orm", () => ({
	and: (...parts: unknown[]) => ({ and: parts.filter(Boolean) }),
	eq: (column: unknown, value: unknown) => ({ eq: [column, value] }),
	isNull: (column: unknown) => ({ isNull: column }),
}))

jest.mock("./enp-in-secretary-org", () => ({ enpInSecretaryOrg: () => ({ on: "org" }) }))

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

	it("restricts acting to ENP Secretary memberships but not viewing", async () => {
		const query = mockJoinQuery([{ enpUserId: "enp-1" }])
		await secretaryCanActForEnp("sec-1", "enp-1")
		const actWhere = JSON.stringify(query.where.mock.calls[0]?.[0])
		query.where.mockClear()
		await secretaryCanViewForEnp("sec-1", "enp-1")
		const viewWhere = JSON.stringify(query.where.mock.calls[0]?.[0])

		expect(actWhere).toContain("secretary_sub_org_memberships.kind")
		expect(viewWhere).not.toContain("secretary_sub_org_memberships.kind")
	})
})

describe("getSecretaryKind", () => {
	function mockKinds(rows: Array<{ kind: string }>) {
		const query = { from: jest.fn(), where: jest.fn().mockResolvedValue(rows) }
		query.from.mockReturnValue(query)
		;(db.select as jest.Mock).mockReturnValue(query)
	}

	it("returns null for non-secretaries", async () => {
		mockKinds([])
		await expect(getSecretaryKind("u-1")).resolves.toBeNull()
	})

	it("returns enterprise only when every membership is enterprise", async () => {
		mockKinds([{ kind: "enterprise" }])
		await expect(getSecretaryKind("u-1")).resolves.toBe("enterprise")
		mockKinds([{ kind: "enterprise" }, { kind: "enp" }])
		await expect(getSecretaryKind("u-1")).resolves.toBe("enp")
	})
})
