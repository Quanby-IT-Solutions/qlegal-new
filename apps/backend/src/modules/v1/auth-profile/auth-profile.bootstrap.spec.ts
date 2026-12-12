import { readFileSync } from "node:fs"
import { join } from "node:path"

import { effectiveAppRole } from "./lib/effective-app-role"

describe("AuthProfileService.getBootstrap", () => {
	it("does not await provider side effects on GET", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8").replace(/\r\n/g, "\n")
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
})

describe("AuthProfileService.bootstrapRole ENP Qredits", () => {
	it("never charges KYC on ENP bootstrap and grants signup bonus instead", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8").replace(/\r\n/g, "\n")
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

describe("AuthProfileService.cancelEnpOnboarding Qredits", () => {
	it("forfeits signup bonus before removing the ENP profile", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8").replace(
			/\r\n/g,
			"\n"
		)
		const start = source.indexOf("async cancelEnpOnboarding(")
		const end = source.indexOf("async cancelPendingEnpCommissionCertificate(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toMatch(/forfeitSignupBonusOnLeaveEnpPortal/)
		expect(method.indexOf("forfeitSignupBonusOnLeaveEnpPortal")).toBeLessThan(
			method.indexOf("delete(enpProfiles)")
		)
	})
})

describe("T-008 §3.7 notarization capability on profile and bootstrap", () => {
	it("computes notarization separately from the label and returns it from both", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8").replace(/\r\n/g, "\n")
		const profile = source.slice(
			source.indexOf("async getProfile("),
			source.indexOf("async getBootstrap(")
		)
		const bootstrap = source.slice(
			source.indexOf("async getBootstrap("),
			source.indexOf("async switchWorkspace(")
		)
		for (const method of [profile, bootstrap]) {
			expect(method).toMatch(/const notarization = evaluateNotarizationEligibility\(\{/)
			expect(method).toMatch(/\n\t+notarization,\n/)
			expect(method).not.toMatch(/evaluateNotarizationEligibility\(\{[^}]*accountRoleBadge/)
		}
	})
})
