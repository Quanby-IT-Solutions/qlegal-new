import { db } from "@/common/database/database.client"
import { resolveUserWorkspace } from "@/common/session/resolve-user-workspace"

import { resolveDoconchainFirmQlegalSubOrgId } from "./resolve-doconchain-workspace-scope"

jest.mock("@/common/session/resolve-user-workspace", () => ({
	resolveUserWorkspace: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockSelectSequence(results: unknown[][]) {
	const select = db.select as jest.Mock
	select.mockReset()
	for (const rows of results) {
		const query = {
			from: jest.fn().mockReturnThis(),
			where: jest.fn().mockReturnThis(),
			limit: jest.fn().mockResolvedValue(rows),
		}
		select.mockReturnValueOnce(query)
	}
}

describe("resolveDoconchainFirmQlegalSubOrgId", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns null in personal workspace (parent DocOnChain branding)", async () => {
		;(resolveUserWorkspace as jest.Mock).mockResolvedValue({
			activeContext: "personal",
			activeSubOrgId: "personal-1",
			firmSubOrgId: "firm-1",
		})

		await expect(
			resolveDoconchainFirmQlegalSubOrgId({
				enpUserId: "enp-1",
				activeContext: "personal",
			})
		).resolves.toBeNull()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns firmSubOrgId when active firm workspace", async () => {
		;(resolveUserWorkspace as jest.Mock).mockResolvedValue({
			activeContext: "firm",
			activeSubOrgId: "firm-1",
			firmSubOrgId: "firm-1",
		})
		mockSelectSequence([
			[{ subOrgId: "personal-1", firmSubOrgId: "firm-1" }],
			[{ kind: "firm", deletedAt: null }],
		])

		await expect(
			resolveDoconchainFirmQlegalSubOrgId({
				enpUserId: "enp-1",
				activeContext: "firm",
			})
		).resolves.toBe("firm-1")
	})

	it("falls back to legacy firm subOrgId when firmSubOrgId is null", async () => {
		;(resolveUserWorkspace as jest.Mock).mockResolvedValue({
			activeContext: "firm",
			activeSubOrgId: "firm-legacy",
			firmSubOrgId: "firm-legacy",
		})
		mockSelectSequence([
			[{ subOrgId: "firm-legacy", firmSubOrgId: null }],
			[{ kind: "firm", deletedAt: null }],
		])

		await expect(
			resolveDoconchainFirmQlegalSubOrgId({
				enpUserId: "enp-1",
				activeContext: "firm",
			})
		).resolves.toBe("firm-legacy")
	})
})
