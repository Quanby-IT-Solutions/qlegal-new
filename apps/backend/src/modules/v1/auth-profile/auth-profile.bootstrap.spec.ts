import { readFileSync } from "node:fs"
import { join } from "node:path"

import { effectiveAppRole } from "./lib/effective-app-role"

describe("AuthProfileService.getBootstrap", () => {
	it("is a read-only path without invite, SC, ALTER, or DocOnChain auto-join", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async getBootstrap(")
		const end = source.indexOf("private async firmSubOrgNameFor(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).not.toMatch(/claimPendingInvitesForUser/)
		expect(method).not.toMatch(/syncEnpScCommissionStatusIfStale/)
		expect(method).not.toMatch(/tryAutoJoinDoconchainOrganization/)
		expect(method).not.toMatch(/ensureMiddleNameColumns/)
		expect(method).not.toMatch(/ALTER TABLE/)
		expect(method).not.toMatch(/getProfile\(/)
	})

	it("maps platform + profile rows the same way as getProfile", () => {
		expect(effectiveAppRole("admin", undefined, undefined)).toBe("admin")
		expect(effectiveAppRole("secretary", undefined, undefined)).toBe("secretary")
		expect(
			effectiveAppRole("none", undefined, {
				userId: "c1",
			} as never)
		).toBe("client")
	})
})
