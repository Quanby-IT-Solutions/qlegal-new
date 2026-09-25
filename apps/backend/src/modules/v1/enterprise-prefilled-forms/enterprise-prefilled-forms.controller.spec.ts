import "reflect-metadata"

import { ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"

import { ROLES_KEY } from "@/shared/decorators/roles.decorator"
import { RoleGuard } from "@/shared/guards/role.guard"

import { EnterprisePrefilledFormsController } from "./enterprise-prefilled-forms.controller"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
	Session: () => () => undefined,
}))

jest.mock("@/config/env.config", () => ({
	env: {
		ENTERPRISE_PREPARED_FORM_RATE_LIMIT_MAX: 60,
		ENTERPRISE_PREPARED_FORM_RATE_LIMIT_WINDOW_MS: 60_000,
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn().mockReturnValue({
			values: jest.fn().mockResolvedValue(undefined),
		}),
	},
}))

describe("EnterprisePrefilledFormsController", () => {
	it("permits exactly sales and super_admin management roles", () => {
		expect(Reflect.getMetadata(ROLES_KEY, EnterprisePrefilledFormsController)).toEqual([
			"sales",
			"super_admin",
		])
	})

	it.each(["sales", "super_admin"] as const)(
		"allows %s through RoleGuard for management endpoints",
		async role => {
			const guard = new RoleGuard(new Reflector())

			await expect(
				guard.canActivate(
					createRoleContext(role, EnterprisePrefilledFormsController.prototype.createDraft)
				)
			).resolves.toBe(true)
		}
	)

	it.each(["admin", "client", "enp"] as const)(
		"rejects %s through RoleGuard for management endpoints",
		async role => {
			const guard = new RoleGuard(new Reflector())

			await expect(
				guard.canActivate(
					createRoleContext(role, EnterprisePrefilledFormsController.prototype.createDraft)
				)
			).rejects.toThrow(ForbiddenException)
		}
	)
})

function createRoleContext(
	role: "sales" | "super_admin" | "admin" | "client" | "enp",
	handler: (...args: never[]) => unknown
) {
	return {
		getHandler: () => handler,
		getClass: () => EnterprisePrefilledFormsController,
		switchToHttp: () => ({
			getRequest: () => ({
				method: "POST",
				url: "/api/v1/enterprise-prefilled-forms",
				qlegalSessionContext: {
					userId: `${role}-user`,
					sessionId: "session-1",
					role,
					subOrgIds: [],
					complianceAuditAccess: false,
				},
			}),
		}),
	} as never
}
