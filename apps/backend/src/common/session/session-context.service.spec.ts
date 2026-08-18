import type { Request } from "express"

import { getAuth } from "@repo/auth"

import { db } from "../database/database.client"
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
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
	subOrgs: { id: "id", ownerId: "ownerId", deletedAt: "deletedAt" },
	secretarySubOrgMemberships: { secretaryUserId: "secretaryUserId", subOrgId: "subOrgId" },
}))

jest.mock("../database/database.client", () => ({
	db: { select: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockGetAuth = getAuth as jest.Mock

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
			subOrgIds: ["firm-sub-org-1", "firm-sub-org-2"],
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
			.mockReturnValueOnce(selectWithWhere([{ subOrgId: "former-secretary-sub-org-1" }]))

		const context = await new SessionContextService().resolveForRequest({ headers: {} } as Request)

		expect(context).toMatchObject({
			userId: "former-secretary-1",
			role: "none",
			subOrgIds: [],
		})
		expect(mockDb.select).toHaveBeenCalledTimes(4)
	})
})
