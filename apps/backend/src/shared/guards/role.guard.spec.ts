import { ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"

import type { QlegalRole } from "../../common/session/qlegal-session.types"
import { Roles, ROLES_KEY } from "../decorators/roles.decorator"
import { RoleGuard } from "./role.guard"

jest.mock("@/common/database/database.client", () => ({
	db: { insert: jest.fn() },
}))

jest.mock("@repo/db/schema", () => ({
	auditEvents: "audit_events",
}))

const { db: mockDb } = jest.requireMock("@/common/database/database.client") as {
	db: { insert: jest.Mock }
}
const mockValues = jest.fn()
const mockInsert = mockDb.insert

describe("RoleGuard", () => {
	const handler = () => undefined
	const controller = class TestController {}

	function makeGuard(role: QlegalRole, userId = "user-1") {
		Reflect.defineMetadata(ROLES_KEY, ["admin", "super_admin"], handler)
		const request = {
			method: "GET",
			originalUrl: "/api/v1/tickets?ignored=true",
			qlegalSessionContext: {
				userId,
				sessionId: "session-1",
				role,
				subOrgIds: [],
				complianceAuditAccess: false,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			},
		}
		const context = {
			getHandler: () => handler,
			getClass: () => controller,
			switchToHttp: () => ({ getRequest: () => request }),
		}
		return {
			guard: new RoleGuard(new Reflector()),
			context: context as unknown as Parameters<RoleGuard["canActivate"]>[0],
		}
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockValues.mockResolvedValue(undefined)
		mockInsert.mockReturnValue({ values: mockValues })
	})

	it.each(["admin", "super_admin"] as const)("allows the %s role", async role => {
		const { guard, context } = makeGuard(role)

		await expect(guard.canActivate(context)).resolves.toBe(true)
		expect(mockInsert).not.toHaveBeenCalled()
	})

	it("denies and audits an authenticated non-admin role", async () => {
		const { guard, context } = makeGuard("client")

		await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException)
		expect(mockInsert).toHaveBeenCalledWith("audit_events")
		expect(mockValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "user-1",
				eventType: "authorization_role_denied",
				payload: {
					reason: "insufficient_role",
					actualRole: "client",
					requiredRoles: ["admin", "super_admin"],
					method: "GET",
					path: "/api/v1/tickets",
				},
			})
		)
	})
})

describe("RoleGuard: method-level @Roles overrides the class-level roles", () => {
	// Same shape as AdminController: class-level admin roles, a super_admin-only method
	// (promoteUserToEnp), and a method that inherits the class roles.
	@Roles("admin", "super_admin")
	class AdminLikeController {
		@Roles("super_admin")
		promoteUserToEnp() {}

		inherited() {}
	}

	function contextFor(method: "promoteUserToEnp" | "inherited", role: QlegalRole) {
		const request = {
			method: "POST",
			originalUrl: "/api/v1/admin/users/promote-enp",
			qlegalSessionContext: { userId: "user-1", role, subOrgIds: [] },
		}
		return {
			getHandler: () => AdminLikeController.prototype[method],
			getClass: () => AdminLikeController,
			switchToHttp: () => ({ getRequest: () => request }),
		} as unknown as Parameters<RoleGuard["canActivate"]>[0]
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockValues.mockResolvedValue(undefined)
		mockInsert.mockReturnValue({ values: mockValues })
	})

	it("refuses admin on the super_admin-only method (the roles are not merged)", async () => {
		const guard = new RoleGuard(new Reflector())
		await expect(guard.canActivate(contextFor("promoteUserToEnp", "admin"))).rejects.toBeInstanceOf(
			ForbiddenException
		)
		expect(mockValues).toHaveBeenCalledWith(
			expect.objectContaining({
				payload: expect.objectContaining({ requiredRoles: ["super_admin"] }),
			})
		)
	})

	it("allows super_admin on the super_admin-only method", async () => {
		const guard = new RoleGuard(new Reflector())
		await expect(guard.canActivate(contextFor("promoteUserToEnp", "super_admin"))).resolves.toBe(
			true
		)
	})

	it("still applies the class-level roles to a method without its own @Roles", async () => {
		const guard = new RoleGuard(new Reflector())
		await expect(guard.canActivate(contextFor("inherited", "admin"))).resolves.toBe(true)
		await expect(guard.canActivate(contextFor("inherited", "client"))).rejects.toBeInstanceOf(
			ForbiddenException
		)
	})
})
