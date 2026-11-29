/**
 * T-014 QA-1: PUT /admin/sub-orgs goes through runOrpcHandler, so a sub_org_admin updating an org
 * outside their admin scope gets 403 (the service's ForbiddenException), not 500.
 */

import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"

process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")

type Procedure = { "~orpc": { handler: (opts: unknown) => Promise<unknown> } }

describe("AdminController.updateSubOrg (T-014 QA-1)", () => {
	it("answers an out-of-scope update with 403 FORBIDDEN, not 500", async () => {
		const { AdminController } = await import("./admin.controller")
		const { AdminService } = await import("./admin.service")
		const controller = Object.create(AdminController.prototype) as Record<string, unknown>
		// The real service method: the scope check throws before any database access.
		controller.service = Object.create(AdminService.prototype)
		const req = {
			qlegalSessionContext: {
				userId: "admin-1",
				role: "sub_org_admin",
				subOrgIds: ["mine", "foreign"],
				adminSubOrgIds: ["mine"],
			},
		}
		const procedure = (await (
			controller.updateSubOrg as (r: unknown, s: unknown) => Promise<Procedure>
		).call(controller, req, { user: { id: "admin-1" } })) as Procedure

		await expect(
			procedure["~orpc"].handler({ input: { id: "foreign", name: "X" }, context: {} })
		).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 })
	})
})
