import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AuthProfileService platform admin phone wiring", () => {
	const source = readFileSync(join(__dirname, "auth-profile.service.ts"), "utf8")

	it("persists phone on users when there is no ENP or client profile", () => {
		expect(source).toContain("if (!enpRow && !clientRow)")
		expect(source).toMatch(/if \(!enpRow && !clientRow\) \{[\s\S]*?phoneE164:\s*data\.phone/)
	})

	it("returns users.phoneE164 for platform-role profile fallback", () => {
		expect(source).toContain("phone: userRow.phoneE164 ?? null")
	})

	it("copies users.phone_e164 onto a new client profile at sign-up", () => {
		expect(source).toMatch(/insert\(clientProfiles\)[\s\S]*?phoneE164:\s*userRow\.phoneE164/)
	})
})
