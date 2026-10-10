import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileController platform session guard", () => {
	it("requires platform-scoped context before profile bootstrap reads", () => {
		const source = readFileSync(join(__dirname, "auth-profile.controller.ts"), "utf8")
		const helperStart = source.indexOf("private requirePlatformSession(")
		const listStart = source.indexOf("@AllowAnonymous()")
		const bootstrapStart = source.indexOf("async getBootstrap(")
		const ensureClientStart = source.indexOf("async ensureClientProfile(")
		expect(helperStart).toBeGreaterThan(-1)
		expect(listStart).toBeGreaterThan(helperStart)
		expect(bootstrapStart).toBeGreaterThan(-1)
		expect(ensureClientStart).toBeGreaterThan(bootstrapStart)

		const helper = source.slice(helperStart, listStart)
		const bootstrapMethod = source.slice(bootstrapStart, ensureClientStart)

		expect(helper).toContain("clearAuthSessionCookies(response)")
		expect(helper).toContain("Session belongs to another platform. Please sign in again.")
		expect(helper).toContain("Authentication required for this platform")
		expect(helper).toContain("Session context does not match authenticated user")
		expect(bootstrapMethod).toContain("const qlegal = this.requirePlatformSession(context, userId)")
		expect(bootstrapMethod).toContain(
			"this.service.getBootstrap(userId, qlegal?.activeContext ?? null)"
		)
	})
})
