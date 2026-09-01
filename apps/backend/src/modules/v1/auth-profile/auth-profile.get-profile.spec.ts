import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileService.getProfile", () => {
	it("does not await provider side effects on GET", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async getProfile(")
		const end = source.indexOf("async getBootstrap(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).not.toMatch(/claimPendingInvitesForUser/)
		expect(method).not.toMatch(/syncEnpScCommissionStatusIfStale/)
		// Allowed fire-and-forget only — must not block GET /me on DocOnChain.
		expect(method).toMatch(/void this\.tryAutoJoinDoconchainOrganization\(userRow\)/)
		expect(method).not.toMatch(/await this\.tryAutoJoinDoconchainOrganization/)
		expect(method).not.toMatch(/ensureMiddleNameColumns/)
		expect(method).not.toMatch(/ALTER TABLE/)
		expect(method).not.toMatch(/expireIdentityIfNeeded/)
		expect(method).toMatch(/effectiveAppRole/)
	})
})
