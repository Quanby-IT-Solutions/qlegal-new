import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileController platform session guard", () => {
	it("lets profile reads project linked global profile data unless the session mismatches platform", () => {
		const source = readFileSync(join(__dirname, "auth-profile.controller.ts"), "utf8")
		const rejectHelperStart = source.indexOf("private rejectPlatformMismatchIfPresent(")
		const readQlegalStart = source.indexOf("private readQlegalSession(")
		const readHelperStart = source.indexOf("private resolveProfileReadSession(")
		const helperStart = source.indexOf("private requirePlatformSession(")
		const listStart = source.indexOf("@AllowAnonymous()")
		const bootstrapStart = source.indexOf("async getBootstrap(")
		const ensureClientStart = source.indexOf("async ensureClientProfile(")
		expect(rejectHelperStart).toBeGreaterThan(-1)
		expect(readQlegalStart).toBeGreaterThan(rejectHelperStart)
		expect(readHelperStart).toBeGreaterThan(-1)
		expect(helperStart).toBeGreaterThan(-1)
		expect(listStart).toBeGreaterThan(helperStart)
		expect(bootstrapStart).toBeGreaterThan(-1)
		expect(ensureClientStart).toBeGreaterThan(bootstrapStart)

		const rejectHelper = source.slice(rejectHelperStart, readQlegalStart)
		const qlegalReader = source.slice(readQlegalStart, readHelperStart)
		const readHelper = source.slice(readHelperStart, helperStart)
		const helper = source.slice(helperStart, listStart)
		const bootstrapMethod = source.slice(bootstrapStart, ensureClientStart)

		expect(rejectHelper).toContain("clearAuthSessionCookies(response)")
		expect(rejectHelper).toContain("Session belongs to another platform. Please sign in again.")
		expect(qlegalReader).toContain("req?.qlegalSessionContext")
		expect(readHelper).toContain("this.readQlegalSession(context, req)")
		expect(readHelper).toContain("this.rejectPlatformMismatchIfPresent(context, req)")
		expect(readHelper).toContain("return null")
		expect(helper).toContain("this.readQlegalSession(context, req)")
		expect(helper).toContain("this.rejectPlatformMismatchIfPresent(context, req)")
		expect(helper).toContain("Authentication required for this platform")
		expect(helper).toContain("Session context does not match authenticated user")
		expect(bootstrapMethod).toContain(
			"const qlegal = this.resolveProfileReadSession(context, userId, req)"
		)
		expect(bootstrapMethod).toContain(
			"this.service.getBootstrap(userId, qlegal?.activeContext ?? null)"
		)
	})
})
