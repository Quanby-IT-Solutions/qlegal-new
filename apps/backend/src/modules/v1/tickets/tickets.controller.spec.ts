import { UnauthorizedException } from "@nestjs/common"
import { GUARDS_METADATA } from "@nestjs/common/constants"

import { ROLES_KEY } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { TicketsController } from "./tickets.controller"

jest.mock("@/common/database/database.client", () => ({
	db: { insert: jest.fn() },
}))

jest.mock("@repo/db/schema", () => ({
	auditEvents: "audit_events",
}))

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		ticket: {
			list: {},
			get: {},
			submit: {},
			listMine: {},
			getMine: {},
			submitMine: {},
			analyticsMine: {},
		},
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
	Session: () => () => undefined,
}))

describe("TicketsController read authorization", () => {
	it("registers static mine read routes before dynamic ticket id routes", () => {
		const names = Object.getOwnPropertyNames(TicketsController.prototype)

		expect(names.indexOf("listMyTickets")).toBeLessThan(names.indexOf("getTicket"))
		expect(names.indexOf("getMyTicket")).toBeLessThan(names.indexOf("getTicket"))
	})

	it.each(["listTickets", "getTicket"] as const)(
		"protects %s with session and admin role guards",
		handlerName => {
			const handler = TicketsController.prototype[handlerName]

			expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([QlegalSessionGuard, RoleGuard])
			expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(["admin", "super_admin"])
		}
	)

	it("rejects an unauthenticated request before role authorization", () => {
		const reflector = {
			getAllAndOverride: jest.fn(() => false),
		} as unknown as import("@nestjs/core").Reflector
		const guard = new QlegalSessionGuard(reflector)
		const context = {
			switchToHttp: () => ({ getRequest: () => ({}) }),
			getHandler: () => Function.prototype,
			getClass: () => Function,
		} as unknown as Parameters<QlegalSessionGuard["canActivate"]>[0]

		expect(() => guard.canActivate(context)).toThrow(UnauthorizedException)
	})

	it.each(["listMyTickets", "getMyTicket", "submitMyTicket", "analyticsMine"] as const)(
		"protects %s with the session guard",
		handlerName => {
			const handler = TicketsController.prototype[handlerName]

			expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([QlegalSessionGuard])
		}
	)
})
