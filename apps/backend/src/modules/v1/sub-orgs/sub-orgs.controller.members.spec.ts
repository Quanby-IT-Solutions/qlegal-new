/**
 * T-014 QA: GET /sub-orgs/:id/members goes through runOrpcHandler, so a caller who isn't an admin
 * of the org (here a QR-joined client) gets 403 FORBIDDEN (the service's ForbiddenException),
 * not 500.
 */

import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"

process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")

type Procedure = { "~orpc": { handler: (opts: unknown) => Promise<unknown> } }

describe("SubOrgsController.members (T-014 QA)", () => {
	it("answers a non-admin member with 403 FORBIDDEN, not 500", async () => {
		const { SubOrgsController } = await import("./sub-orgs.controller")
		const { SubOrgsService } = await import("./sub-orgs.service")
		// The real service: the role gate throws before any database access.
		const controller = new SubOrgsController(new SubOrgsService())
		const qlegal = {
			userId: "cli-b",
			role: "client",
			subOrgIds: ["firm"],
			adminSubOrgIds: [],
		}
		const procedure = (await controller.members(
			{ headers: {} } as never,
			{
				user: { id: "cli-b" },
			} as never
		)) as unknown as Procedure

		await expect(
			procedure["~orpc"].handler({ input: { id: "firm" }, context: { qlegal } })
		).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 })
	})
})
