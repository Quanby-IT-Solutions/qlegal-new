/**
 * T-007: revoke and the SC lookup are superadmin-only, checked with the real `RoleGuard` against
 * the real `AdminController` metadata (`getAllAndOverride`: a method role overrides the class's).
 * Approve keeps the class roles; its revoked-lineage rule is enforced in the service.
 */
import { ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { randomBytes } from "node:crypto"

jest.setTimeout(240_000)

type Guard = { canActivate: (ctx: unknown) => Promise<boolean> }

describe("AdminController T-007 roles (real RoleGuard)", () => {
	let guard: Guard
	let controller: Function

	beforeAll(async () => {
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_t007_test"
		process.env.CORS_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost"
		// A throwaway value for this process only: the auth package refuses placeholder-looking ones.
		process.env.BETTER_AUTH_SECRET ??= randomBytes(24).toString("hex")
		const { RoleGuard } = await import("@/shared/guards/role.guard")
		const { AdminController } = await import("./admin.controller")
		// The denial audit row is the guard's own concern (role.guard.spec); no database here.
		jest
			.spyOn(
				RoleGuard.prototype as unknown as { auditDeniedRole: () => Promise<void> },
				"auditDeniedRole"
			)
			.mockResolvedValue(undefined)
		guard = new RoleGuard(new Reflector()) as unknown as Guard
		controller = AdminController
	})

	function contextFor(method: string, role: string) {
		const handler = (controller.prototype as Record<string, Function>)[method]
		if (!handler) throw new Error(`no handler ${method}`)
		return {
			getHandler: () => handler,
			getClass: () => controller,
			switchToHttp: () => ({
				getRequest: () => ({
					method: "POST",
					originalUrl: `/admin/${method}`,
					qlegalSessionContext: { userId: `u_${role}`, role, subOrgIds: [] },
				}),
			}),
		}
	}

	it.each(["revokeEnpCommissionCertificate", "verifyNpnCommission"])(
		"lets a superadmin call %s",
		async method => {
			await expect(guard.canActivate(contextFor(method, "super_admin"))).resolves.toBe(true)
		}
	)

	it.each([
		["revokeEnpCommissionCertificate", "admin"],
		["revokeEnpCommissionCertificate", "sub_org_admin"],
		["revokeEnpCommissionCertificate", "enp"],
		["verifyNpnCommission", "admin"],
		["verifyNpnCommission", "sub_org_admin"],
	])("refuses %s to a %s", async (method, role) => {
		await expect(guard.canActivate(contextFor(method, role))).rejects.toBeInstanceOf(
			ForbiddenException
		)
	})

	it("keeps approve open to admins at the guard (the service gates a revoked lineage)", async () => {
		await expect(
			guard.canActivate(contextFor("approveEnpCommissionCertificate", "admin"))
		).resolves.toBe(true)
	})
})
