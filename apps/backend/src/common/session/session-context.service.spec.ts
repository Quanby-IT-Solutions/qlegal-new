import type { Request } from "express"

import { getAuth } from "@repo/auth"

import { db } from "../database/database.client"
import { resolveUserWorkspace } from "./resolve-user-workspace"
import { SessionContextService } from "./session-context.service"

jest.mock("@repo/auth", () => ({
	getAuth: jest.fn(),
}))

jest.mock("better-auth/node", () => ({
	fromNodeHeaders: jest.fn(),
}))

jest.mock("@repo/db/schema", () => ({
	users: {
		id: "id",
		deletedAt: "deletedAt",
		platformRole: "platformRole",
		complianceAuditAccess: "complianceAuditAccess",
	},
	enpProfiles: { userId: "userId", subOrgId: "subOrgId" },
	clientProfiles: { userId: "userId" },
	subOrgs: { id: "id", ownerId: "ownerId", deletedAt: "deletedAt" },
	secretarySubOrgMemberships: { secretaryUserId: "secretaryUserId", subOrgId: "subOrgId" },
}))

jest.mock("../database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("./resolve-user-workspace", () => ({
	resolveUserWorkspace: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockGetAuth = getAuth as jest.Mock
const mockResolveUserWorkspace = resolveUserWorkspace as jest.Mock

function selectWithLimit(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
		}),
	}
}

function selectWithWhere(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(rows) }),
	}
}

describe("SessionContextService", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockResolveUserWorkspace.mockResolvedValue({
			activeContext: "personal",
			activeSubOrgId: "client-personal-1",
			personalSubOrgId: "client-personal-1",
			firmSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		})
	})

	it("includes secretary sub-org memberships in the resolved session context", async () => {
		const userRow = {
			deletedAt: null,
			platformRole: "secretary",
			complianceAuditAccess: false,
		}
		const secretaryMembershipRows = [{ subOrgId: "firm-sub-org-1" }, { subOrgId: "firm-sub-org-2" }]
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "secretary-user-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select
			.mockReturnValueOnce(selectWithLimit([userRow]))
			.mockReturnValueOnce(selectWithLimit([]))
			.mockReturnValueOnce(selectWithLimit([]))
			.mockReturnValueOnce(selectWithWhere([]))
			.mockReturnValueOnce(selectWithWhere(secretaryMembershipRows))

		const context = await new SessionContextService().resolveForRequest({ headers: {} } as Request)

		expect(context).toMatchObject({
			userId: "secretary-user-1",
			role: "secretary",
			subOrgIds: expect.arrayContaining(["firm-sub-org-1", "firm-sub-org-2", "client-personal-1"]),
		})
	})

	it("does not include secretary memberships in a non-secretary session context", async () => {
		const userRow = {
			deletedAt: null,
			platformRole: "none",
			complianceAuditAccess: false,
		}
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "former-secretary-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select
			.mockReturnValueOnce(selectWithLimit([userRow]))
			.mockReturnValueOnce(selectWithLimit([]))
			.mockReturnValueOnce(selectWithLimit([]))
			.mockReturnValueOnce(selectWithWhere([]))

		const context = await new SessionContextService().resolveForRequest({ headers: {} } as Request)

		expect(context).toMatchObject({
			userId: "former-secretary-1",
			role: "none",
			subOrgIds: ["client-personal-1"],
		})
	})

	it("H1: a sub_org_admin's admin scope is owned orgs only, never a firm joined as a client", async () => {
		const userRow = {
			deletedAt: null,
			platformRole: "sub_org_admin",
			complianceAuditAccess: false,
		}
		mockResolveUserWorkspace.mockResolvedValue({
			activeContext: "firm",
			activeSubOrgId: "victim-firm-1",
			personalSubOrgId: "admin-personal-1",
			firmSubOrgId: "victim-firm-1",
			availableContexts: { personal: true, firm: { subOrgId: "victim-firm-1", name: "Victim" } },
		})
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "sub-admin-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select
			.mockReturnValueOnce(selectWithLimit([userRow]))
			.mockReturnValueOnce(selectWithLimit([]))
			.mockReturnValueOnce(
				selectWithLimit([{ userId: "sub-admin-1", firmSubOrgId: "victim-firm-1" }])
			)
			.mockReturnValueOnce(selectWithWhere([{ id: "own-firm-1", path: null }]))

		const context = await new SessionContextService().resolveForRequest({ headers: {} } as Request)

		expect(context?.subOrgIds).toEqual(expect.arrayContaining(["own-firm-1", "victim-firm-1"]))
		expect(context?.adminSubOrgIds).toEqual(["own-firm-1"])
	})

	it("always includes ENP practice subOrgId for QuickSign file tenancy", async () => {
		const userRow = {
			deletedAt: null,
			platformRole: "none",
			complianceAuditAccess: false,
		}
		mockResolveUserWorkspace.mockResolvedValue({
			activeContext: "personal",
			activeSubOrgId: "client-personal-1",
			personalSubOrgId: "client-personal-1",
			firmSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		})
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "enp-user-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select
			.mockReturnValueOnce(selectWithLimit([userRow]))
			.mockReturnValueOnce(selectWithLimit([{ userId: "enp-user-1", subOrgId: "enp-practice-1" }]))
			.mockReturnValueOnce(
				selectWithLimit([{ userId: "enp-user-1", subOrgId: "client-personal-1" }])
			)
			.mockReturnValueOnce(selectWithWhere([{ id: "client-personal-1" }]))

		const context = await new SessionContextService().resolveForRequest({ headers: {} } as Request)

		expect(context?.subOrgIds).toEqual(
			expect.arrayContaining(["client-personal-1", "enp-practice-1"])
		)
	})

	it("keeps a deactivated session available for bootstrap status", async () => {
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "deactivated-user-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select.mockReturnValueOnce(
			selectWithLimit([
				{
					email: "deactivated@example.com",
					deletedAt: new Date(),
					platformRole: "none",
					complianceAuditAccess: false,
				},
			])
		)

		await expect(new SessionContextService().resolveForRequest({ headers: {} } as Request)).resolves.toMatchObject(
			{
				userId: "deactivated-user-1",
				sessionId: "session-1",
				accountStatus: "deactivated",
				role: "none",
			}
		)
	})
})
