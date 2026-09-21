jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn() },
}))

import {
	effectiveFirmIdForWorkspace,
	type ResolvedWorkspace,
} from "./resolve-user-workspace"

describe("effectiveFirmIdForWorkspace", () => {
	const base: ResolvedWorkspace = {
		activeContext: "personal" as const,
		activeSubOrgId: "personal-1",
		personalSubOrgId: "personal-1",
		firmSubOrgId: "firm-1",
		availableContexts: {
			personal: true,
			firm: { subOrgId: "firm-1", name: "Acme Law" },
		},
	}

	it("returns null in personal context even when firm membership exists", () => {
		expect(effectiveFirmIdForWorkspace(base)).toBeNull()
	})

	it("returns firm id only when active context is firm", () => {
		expect(
			effectiveFirmIdForWorkspace({
				...base,
				activeContext: "firm",
				activeSubOrgId: "firm-1",
			})
		).toBe("firm-1")
	})
})
