import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileService.acceptTerms", () => {
	it("requires platform-entry identity verification before persisting terms acceptance", () => {
		const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")
		const start = source.indexOf("async acceptTerms(")
		const end = source.indexOf("async updateProfile(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/assertPlatformEntryKycVerified/)
		expect(method).toMatch(/ORPCError\("FORBIDDEN"/)
	})
})
