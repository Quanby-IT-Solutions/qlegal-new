import "reflect-metadata"

import { ForbiddenException, UnauthorizedException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"

import { ROLES_KEY } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import {
	PublicSalesEventsController,
	SalesEventsController,
} from "./sales-events.controller"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous:
		() =>
		(target: object, propertyKey?: string | symbol, descriptor?: PropertyDescriptor): void => {
			if (propertyKey && descriptor?.value) {
				const handler = descriptor.value as object
				Reflect.defineMetadata("PUBLIC", true, handler)
				return
			}
			Reflect.defineMetadata("PUBLIC", true, target)
		},
	Session: () => () => undefined,
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn().mockReturnValue({
			values: jest.fn().mockResolvedValue(undefined),
		}),
	},
}))

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "https://stg-qlegal.quanbyit.com",
}))

describe("SalesEventsController", () => {
	it("permits exactly sales and super_admin management roles", () => {
		expect(Reflect.getMetadata(ROLES_KEY, SalesEventsController)).toEqual([
			"sales",
			"super_admin",
		])
	})

	it.each(["sales", "super_admin"] as const)("allows %s through RoleGuard", async role => {
		const guard = new RoleGuard(new Reflector())

		await expect(
			guard.canActivate(createRoleContext(role, SalesEventsController.prototype.create))
		).resolves.toBe(true)
	})

	it.each(["admin", "client", "enp"] as const)("rejects %s through RoleGuard", async role => {
		const guard = new RoleGuard(new Reflector())

		await expect(
			guard.canActivate(createRoleContext(role, SalesEventsController.prototype.create))
		).rejects.toThrow(ForbiddenException)
	})
})

describe("PublicSalesEventsController", () => {
	it("allows anonymous QR resolve but requires a session for public sign-in", () => {
		const guard = new QlegalSessionGuard(new Reflector())

		expect(
			guard.canActivate(
				createPublicContext(PublicSalesEventsController.prototype.resolvePublic, null)
			)
		).toBe(true)
		expect(() =>
			guard.canActivate(createPublicContext(PublicSalesEventsController.prototype.signInPublic, null))
		).toThrow(UnauthorizedException)
		expect(
			guard.canActivate(
				createPublicContext(PublicSalesEventsController.prototype.signInPublic, "user-1")
			)
		).toBe(true)
	})
})

function createRoleContext(
	role: "sales" | "super_admin" | "admin" | "client" | "enp",
	handler: (...args: never[]) => unknown
) {
	return {
		getHandler: () => handler,
		getClass: () => SalesEventsController,
		switchToHttp: () => ({
			getRequest: () => ({
				method: "POST",
				url: "/api/v1/sales-events",
				originalUrl: "/api/v1/sales-events",
				qlegalSessionContext: {
					userId: `${role}-user`,
					sessionId: "session-1",
					role,
					subOrgIds: [],
					complianceAuditAccess: false,
					activeContext: "personal",
					activeSubOrgId: null,
					availableContexts: { personal: true, firm: null },
				},
			}),
		}),
	} as never
}

function createPublicContext(handler: (...args: never[]) => unknown, userId: string | null) {
	return {
		getHandler: () => handler,
		getClass: () => PublicSalesEventsController,
		switchToHttp: () => ({
			getRequest: () => ({
				qlegalSessionContext: userId
					? {
							userId,
							sessionId: "session-1",
							role: "client",
							subOrgIds: [],
							complianceAuditAccess: false,
							activeContext: "personal",
							activeSubOrgId: null,
							availableContexts: { personal: true, firm: null },
						}
					: null,
			}),
		}),
	} as never
}
