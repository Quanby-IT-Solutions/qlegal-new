import { db } from "@/common/database/database.client"

import { assertSubOrgInPlatform } from "./platform-scope"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@repo/db/schema", () => ({
	subOrgs: {
		id: "sub_orgs.id",
		platformId: "sub_orgs.platform_id",
		deletedAt: "sub_orgs.deleted_at",
	},
}))

const mockDb = db as unknown as { select: jest.Mock }

function selectSubOrg(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({
				limit: jest.fn().mockResolvedValue(rows),
			}),
		}),
	}
}

describe("assertSubOrgInPlatform", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects a sub-org outside the active platform", async () => {
		mockDb.select.mockReturnValueOnce(selectSubOrg([]))

		await expect(assertSubOrgInPlatform("foreign-org", "qlegal")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
	})
})
