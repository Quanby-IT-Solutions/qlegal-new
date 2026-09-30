import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileService tenant bootstrap", () => {
	const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")

	it("stamps client profile bootstrap rows with the active platform", () => {
		const start = source.indexOf("async ensureClientProfile(")
		const end = source.indexOf("async bootstrapRole(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toContain("platformId = DEFAULT_PLATFORM_ID")
		expect(method).toMatch(/insert\(clientProfiles\)[\s\S]*platformId,/)
	})

	it("stamps ENP bootstrap profile and personal sub-org rows with the active platform", () => {
		const start = source.indexOf("async bootstrapRole(")
		const end = source.indexOf("async cancelEnpOnboarding(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toContain("platformId = DEFAULT_PLATFORM_ID")
		expect(method).toMatch(/insert\(subOrgs\)[\s\S]*platformId,/)
		expect(method).toMatch(/insert\(enpProfiles\)[\s\S]*platformId,/)
	})
})
