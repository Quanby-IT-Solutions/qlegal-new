import { db } from "@/common/database/database.client"
import { firmSubOrgIdForOwner } from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	effectiveFirmIdForWorkspace,
	resolveUserWorkspace,
	type ResolvedWorkspace,
} from "./resolve-user-workspace"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn() },
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForOwner: jest.fn(),
}))

jest.mock("@/modules/v1/events/lib/enp-presence", () => ({
	workspacePresenceIdToClearOnSwitch: jest.fn().mockReturnValue(null),
}))

const dbMock = db as unknown as { select: jest.Mock }
const firmSubOrgIdForOwnerMock = firmSubOrgIdForOwner as jest.Mock

function queueSelectResults(...results: unknown[][]) {
	for (const rows of results) {
		dbMock.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue(rows),
				}),
			}),
		})
	}
}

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

describe("resolveUserWorkspace owned firm fallback", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		firmSubOrgIdForOwnerMock.mockResolvedValue(null)
	})

	it("gives sub_org_admin owners firm context when they have no membership or personal org", async () => {
		queueSelectResults(
			[{ activeWorkspace: "personal", platformRole: "sub_org_admin" }],
			[],
			[],
			[{ name: "Recososa Law", kind: "firm", deletedAt: null }]
		)
		firmSubOrgIdForOwnerMock.mockResolvedValue("owned-firm-1")

		const workspace = await resolveUserWorkspace("admin-1")

		expect(firmSubOrgIdForOwnerMock).toHaveBeenCalledWith("admin-1")
		expect(workspace).toEqual({
			activeContext: "firm",
			activeSubOrgId: "owned-firm-1",
			personalSubOrgId: null,
			firmSubOrgId: "owned-firm-1",
			availableContexts: {
				personal: false,
				firm: { subOrgId: "owned-firm-1", name: "Recososa Law" },
			},
		})
	})

	it("prefers client/ENP membership firm over owned firm", async () => {
		queueSelectResults(
			[{ activeWorkspace: "firm", platformRole: "sub_org_admin" }],
			[{ subOrgId: "personal-1", firmSubOrgId: "member-firm" }],
			[],
			[{ name: "Member Firm", kind: "firm", deletedAt: null }]
		)

		const workspace = await resolveUserWorkspace("admin-1")

		expect(firmSubOrgIdForOwnerMock).not.toHaveBeenCalled()
		expect(workspace.firmSubOrgId).toBe("member-firm")
		expect(workspace.availableContexts.firm).toEqual({
			subOrgId: "member-firm",
			name: "Member Firm",
		})
		expect(workspace.activeContext).toBe("firm")
	})

	it("does not treat platform-admin ownership as firm workspace", async () => {
		queueSelectResults([{ activeWorkspace: "personal", platformRole: "admin" }], [], [])

		const workspace = await resolveUserWorkspace("platform-admin-1")

		expect(firmSubOrgIdForOwnerMock).not.toHaveBeenCalled()
		expect(workspace).toEqual({
			activeContext: "personal",
			activeSubOrgId: null,
			personalSubOrgId: null,
			firmSubOrgId: null,
			availableContexts: {
				personal: true,
				firm: null,
			},
		})
	})
})

function queueSecretaryFirmMembership(rows: unknown[]) {
	dbMock.select.mockReturnValueOnce({
		from: jest.fn().mockReturnValue({
			innerJoin: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					orderBy: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue(rows),
					}),
				}),
			}),
		}),
	})
}

describe("resolveUserWorkspace secretary firm membership", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		firmSubOrgIdForOwnerMock.mockResolvedValue(null)
	})

	it("resolves firm context from secretary_sub_org_memberships", async () => {
		queueSelectResults([{ activeWorkspace: "personal", platformRole: "secretary" }], [], [])
		queueSecretaryFirmMembership([{ subOrgId: "firm-sec-1", name: "Secretary Firm" }])

		const workspace = await resolveUserWorkspace("secretary-1")

		expect(workspace).toEqual({
			activeContext: "firm",
			activeSubOrgId: "firm-sec-1",
			personalSubOrgId: null,
			firmSubOrgId: "firm-sec-1",
			availableContexts: {
				personal: false,
				firm: { subOrgId: "firm-sec-1", name: "Secretary Firm" },
			},
		})
	})

	it("leaves secretary without firm membership in personal context", async () => {
		queueSelectResults([{ activeWorkspace: "personal", platformRole: "secretary" }], [], [])
		queueSecretaryFirmMembership([])

		const workspace = await resolveUserWorkspace("secretary-2")

		expect(workspace).toEqual({
			activeContext: "personal",
			activeSubOrgId: null,
			personalSubOrgId: null,
			firmSubOrgId: null,
			availableContexts: {
				personal: true,
				firm: null,
			},
		})
	})
})
