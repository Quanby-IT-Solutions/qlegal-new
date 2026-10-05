import { readFileSync } from "node:fs"
import { join } from "node:path"

import { effectiveAppRole } from "./lib/effective-app-role"

describe("AuthProfileService.getBootstrap", () => {
	it("does not await provider side effects on GET", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async getBootstrap(")
		// End before switchWorkspace (which legitimately calls getProfile after a write).
		const end = source.indexOf("async switchWorkspace(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).not.toMatch(/claimPendingInvitesForUser/)
		expect(method).not.toMatch(/syncEnpScCommissionStatusIfStale/)
		expect(method).toMatch(/void this\.tryAutoJoinDoconchainOrganization\(/)
		expect(method).not.toMatch(/await this\.tryAutoJoinDoconchainOrganization/)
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

	it("honors superadmin KYC bypass in the bootstrap identity status", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async getBootstrap(")
		const end = source.indexOf("async switchWorkspace(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/kycBypass: users\.kycBypass/)
		expect(method).toMatch(/const kycBypass = userRow\.kycBypass === true/)
		expect(method).toMatch(/mapEffectiveIdentityStatus\(enpRow\.identityStatus, kycBypass\)/)
		expect(method).toMatch(/mapEffectiveIdentityStatus\(clientRow\.identityStatus, kycBypass\)/)
		expect(method).toMatch(/mapEffectiveIdentityStatus\(undefined, kycBypass\)/)
	})
})

describe("AuthProfileService.bootstrapRole ENP Qredits", () => {
	it("never charges KYC on ENP bootstrap and grants signup bonus instead", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async bootstrapRole(")
		const end = source.indexOf("async cancelEnpOnboarding(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).not.toMatch(/chargeEnpBootstrapKycToken/)
		expect(method).not.toMatch(/chargeKycToken/)
		expect(method).not.toMatch(/chargeSeededKyc/)
		expect(method).toMatch(/ensurePersonalSignupBonus/)
	})
})
