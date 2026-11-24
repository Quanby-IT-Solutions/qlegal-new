import { clientProfiles, sessions, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { firmSubOrgIdForOwner } from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	effectiveFirmIdForWorkspace,
	ensureClientPersonalSubOrgId,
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

describe("ensureClientPersonalSubOrgId keeps a firm-only user in the firm workspace", () => {
	const dbWrites = db as unknown as { update: jest.Mock; insert: jest.Mock }
	const updates: Array<{ table: unknown; set: Record<string, unknown> }> = []
	const inserts: unknown[] = []
	const order: string[] = []

	beforeEach(() => {
		jest.clearAllMocks()
		updates.length = 0
		inserts.length = 0
		order.length = 0
		firmSubOrgIdForOwnerMock.mockResolvedValue(null)
		dbWrites.update.mockImplementation((table: unknown) => ({
			set: (set: Record<string, unknown>) => {
				updates.push({ table, set })
				order.push("update")
				return { where: jest.fn().mockResolvedValue(undefined) }
			},
		}))
		dbWrites.insert.mockImplementation((table: unknown) => ({
			values: jest.fn().mockImplementation(() => {
				inserts.push(table)
				order.push("insert")
				return Promise.resolve(undefined)
			}),
		}))
	})

	// Enterprise repro: an ENP still on their firm org has no personal workspace. The ENP
	// full-cancellation Qredit charge needs the shared free-Qredit pool, which creates one.
	// That used to flip the ENP to Personal, so the cancelled firm appointment and review
	// vanished from their lists mid-flow and the shell dropped the firm workspace.
	it("pins users and sessions to firm before creating the personal org for an enterprise ENP", async () => {
		queueSelectResults(
			[], // ensure: client profile
			[{ subOrgId: "firm-1", firstName: "Elena", lastName: "Reyes" }], // ensure: ENP profile
			[{ id: "firm-1", kind: "firm", deletedAt: null }], // ensure: ENP org is a firm
			[{ name: "Atty. Elena Reyes" }], // ensure: user name
			[{ activeWorkspace: "personal", platformRole: null }], // resolve: user
			[], // resolve: client profile
			[{ subOrgId: "firm-1", firmSubOrgId: null }], // resolve: ENP profile
			[{ kind: "firm", deletedAt: null }], // resolve: ENP org kind
			[{ name: "Reyes Notarial Office", kind: "firm", deletedAt: null }] // resolve: legacy firm
		)

		const personalId = await ensureClientPersonalSubOrgId("enp-1")

		expect(personalId).toEqual(expect.any(String))
		expect(updates).toEqual([
			{ table: users, set: expect.objectContaining({ activeWorkspace: "firm" }) },
			{ table: sessions, set: expect.objectContaining({ activeWorkspace: "firm" }) },
		])
		expect(inserts).toEqual([subOrgs, clientProfiles])
		expect(order).toEqual(["update", "update", "insert", "insert"])
	})

	it("leaves a personal-only (non-enterprise) user's preference alone", async () => {
		queueSelectResults(
			[], // ensure: client profile
			[], // ensure: ENP profile
			[{ name: "Maria Santos" }], // ensure: user name
			[{ activeWorkspace: "personal", platformRole: null }], // resolve: user
			[], // resolve: client profile
			[] // resolve: ENP profile
		)

		await ensureClientPersonalSubOrgId("client-1")

		expect(updates).toEqual([])
		expect(inserts).toEqual([subOrgs, clientProfiles])
	})
})
