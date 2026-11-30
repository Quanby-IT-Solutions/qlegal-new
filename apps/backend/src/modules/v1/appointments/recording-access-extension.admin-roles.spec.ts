import "reflect-metadata"

import { ForbiddenException, type ExecutionContext } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { QlegalRole } from "@/common/session/qlegal-session.types"
import { RoleGuard } from "@/shared/guards/role.guard"

import { AppointmentsController } from "./appointments.controller"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
	Session: () => () => undefined,
}))
jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => "test" }),
	publicAppUrl: () => "https://qlegal.test",
}))
jest.mock("@/common/database/database.client", () => ({
	db: { insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }) },
}))

function contextFor(role: QlegalRole, handler: (...args: never[]) => unknown): ExecutionContext {
	return {
		getHandler: () => handler,
		getClass: () => AppointmentsController,
		switchToHttp: () => ({
			getRequest: () => ({
				method: "POST",
				url: "/appointments/admin/recording-access-extensions/pi/mark-refunded",
				qlegalSessionContext: { userId: "user-1", role, subOrgIds: [] },
			}),
		}),
	} as unknown as ExecutionContext
}

describe("recording access extension admin actions", () => {
	const controllerSource = readFileSync(join(__dirname, "appointments.controller.ts"), "utf8").replace(/\r\n/g, "\n")
	const contractSource = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/contracts/src/modules/v1/appointments/appointments.contract.ts"
		),
		"utf8"
	)

	it.each([
		"adminListRecordingAccessExtensions",
		"adminConfirmRecordingAccessExtension",
		"adminRejectRecordingAccessExtension",
		"adminMarkRecordingAccessExtensionRefunded",
	])("%s is restricted to admin and super_admin by RoleGuard", method => {
		expect(controllerSource).toMatch(
			new RegExp(
				`@UseGuards\\(QlegalSessionGuard, RoleGuard\\)\\s*@Roles\\("admin", "super_admin"\\)\\s*@Implement\\(v1\\.appointment\\.${method}\\)\\s*async ${method}\\(`
			)
		)
		expect(contractSource).toContain(`${method}: oc`)
	})

	it("hands the mark-refunded action the signed-in admin, not a client-supplied id", () => {
		const start = controllerSource.indexOf("async adminMarkRecordingAccessExtensionRefunded(")
		const method = controllerSource.slice(start, start + 600)
		expect(method).toContain("resolveQlegalContext(context, session)")
		expect(method).toContain("adminMarkRefunded(")
		expect(method).toContain("input.paymentIntentId,")
		expect(method).toContain("qlegal.userId")
	})

	it("resolves View proof with Nest req so admin role survives when oRPC qlegal is null", () => {
		expect(controllerSource).toContain(
			"async getRecordingAccessExtensionProofUrl(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(controllerSource).toContain(
			"const qlegal = resolveQlegalContext(context, session, req)\n\t\t\t\treturn this.recordingAccessExtensions.getProofUrl(qlegal, input.paymentIntentId)"
		)
	})

	describe("RoleGuard on the mark-refunded handler", () => {
		const handler = AppointmentsController.prototype.adminMarkRecordingAccessExtensionRefunded

		it.each(["admin", "super_admin"] as const)("lets %s through", async role => {
			await expect(
				new RoleGuard(new Reflector()).canActivate(contextFor(role, handler))
			).resolves.toBe(true)
		})

		it.each(["client", "enp", "none", "sub_org_admin", "secretary", "warehouse"] as const)(
			"forbids %s",
			async role => {
				await expect(
					new RoleGuard(new Reflector()).canActivate(contextFor(role, handler))
				).rejects.toThrow(ForbiddenException)
			}
		)
	})
})
