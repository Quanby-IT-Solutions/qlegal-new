import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { Request } from "express"

import { getAuth, resolvePlatformIdFromHeaders } from "@repo/auth"

import { db } from "../database/database.client"
import { resolveUserWorkspace } from "./resolve-user-workspace"
import { SessionContextService } from "./session-context.service"

jest.mock(
	"@repo/auth",
	() => ({
		getAuth: jest.fn(),
		resolvePlatformIdFromHeaders: jest.fn(() => "qlegal"),
	}),
	{ virtual: true }
)

jest.mock("better-auth/node", () => ({
	fromNodeHeaders: jest.fn(),
}))

jest.mock("@repo/db/schema", () => ({
	users: {
		id: "id",
		platformId: "platformId",
		deletedAt: "deletedAt",
		platformRole: "platformRole",
		complianceAuditAccess: "complianceAuditAccess",
	},
	enpProfiles: { userId: "userId", subOrgId: "subOrgId" },
	clientProfiles: { userId: "userId" },
	subOrgs: { id: "id", ownerId: "ownerId", platformId: "platformId", deletedAt: "deletedAt" },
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
const mockResolvePlatformIdFromHeaders = resolvePlatformIdFromHeaders as jest.Mock
const mockResolveUserWorkspace = resolveUserWorkspace as jest.Mock

function selectWithLimit(rows: unknown[]) {
	return {
		from: jest.fn().mockReturnValue({
			where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
		}),
	}
}

function selectWithWhere(rows: unknown[]) {
	const query = { where: jest.fn().mockResolvedValue(rows) }
	return {
		from: jest.fn().mockReturnValue({
			...query,
			innerJoin: jest.fn().mockReturnValue(query),
		}),
	}
}

describe("SessionContextService", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockResolvePlatformIdFromHeaders.mockReturnValue("qlegal")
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
			platformId: "qlegal",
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
			platformId: "qlegal",
			userId: "secretary-user-1",
			role: "secretary",
			subOrgIds: expect.arrayContaining(["firm-sub-org-1", "firm-sub-org-2", "client-personal-1"]),
		})
	})

	it("does not include secretary memberships in a non-secretary session context", async () => {
		const userRow = {
			platformId: "qlegal",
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

	it("always includes ENP practice subOrgId for QuickSign file tenancy", async () => {
		const userRow = {
			platformId: "qlegal",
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

	it("rejects a session whose user belongs to a different request platform", async () => {
		mockResolvePlatformIdFromHeaders.mockReturnValue("notarioph")
		mockGetAuth.mockReturnValue({
			api: {
				getSession: jest
					.fn()
					.mockResolvedValue({ user: { id: "qlegal-user-1" }, session: { id: "session-1" } }),
			},
		})
		mockDb.select.mockReturnValueOnce(
			selectWithLimit([
				{
					platformId: "qlegal",
					deletedAt: null,
					platformRole: "none",
					complianceAuditAccess: false,
				},
			])
		)

		const req = {
			headers: { host: "app.notario.ph" },
		} as Request
		const context = await new SessionContextService().resolveForRequest(req)

		expect(context).toBeNull()
		expect(req.qlegalSessionPlatformMismatch).toEqual({
			userId: "qlegal-user-1",
			userPlatformId: "qlegal",
			requestPlatformId: "notarioph",
		})
		expect(mockResolveUserWorkspace).not.toHaveBeenCalled()
	})

	it("says why it rejected the platform instead of dropping the session silently", async () => {
		// A silent null here reaches the client as a bare 401 on every authenticated route
		// immediately after a *successful* sign-in, which reads as a broken token and sends
		// you looking anywhere but at platform scoping. One warn line is the whole diagnosis.
		const warn = jest.spyOn(console, "warn").mockImplementation(() => {})
		try {
			mockResolvePlatformIdFromHeaders.mockReturnValue("notarioph")
			mockGetAuth.mockReturnValue({
				api: {
					getSession: jest
						.fn()
						.mockResolvedValue({ user: { id: "qlegal-user-1" }, session: { id: "session-1" } }),
				},
			})
			mockDb.select.mockReturnValueOnce(
				selectWithLimit([
					{
						platformId: "qlegal",
						deletedAt: null,
						platformRole: "none",
						complianceAuditAccess: false,
					},
				])
			)

			await new SessionContextService().resolveForRequest({
				headers: { host: "app.notario.ph" },
			} as Request)

			expect(warn).toHaveBeenCalledWith(
				"SessionContextService platform mismatch",
				expect.objectContaining({
					userId: "qlegal-user-1",
					userPlatformId: "qlegal",
					requestPlatformId: "notarioph",
				})
			)
		} finally {
			warn.mockRestore()
		}
	})

	it("filters secretary memberships through same-platform sub-orgs", () => {
		const source = readFileSync(join(__dirname, "session-context.service.ts"), "utf8")
		const secretaryQueryStart = source.indexOf('userRow.platformRole === "secretary"')
		const secretaryQuery = source.slice(
			secretaryQueryStart,
			source.indexOf(": Promise.resolve([])", secretaryQueryStart)
		)

		expect(secretaryQuery).toContain(".innerJoin(subOrgs")
		expect(secretaryQuery).toContain("eq(subOrgs.platformId, requestPlatformId)")
		expect(secretaryQuery).toContain("isNull(subOrgs.deletedAt)")
	})
})
