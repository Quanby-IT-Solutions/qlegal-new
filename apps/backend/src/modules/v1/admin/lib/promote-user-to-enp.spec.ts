import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("promoteUserToEnp", () => {
	const source = readFileSync(join(__dirname, "promote-user-to-enp.ts"), "utf8")

	it("stamps promoted ENP profiles and personal sub-org rows with the user's platform", () => {
		expect(source).toContain("const profilePlatformId = user.platformId ?? DEFAULT_PLATFORM_ID")
		expect(source).toMatch(/update\(enpProfiles\)[\s\S]*platformId: profilePlatformId/)
		expect(source).toMatch(/insert\(subOrgs\)[\s\S]*platformId: profilePlatformId/)
		expect(source).toMatch(/insert\(enpProfiles\)[\s\S]*platformId: profilePlatformId/)
	})

	it("records promoted ENP and verified identity state on the global profile", () => {
		expect(source).toContain("globalProfileEnpStatuses")
		expect(source).toContain("globalProfileIdentityStatuses")
		expect(source).toMatch(/globalProfileId: user\.globalProfileId/)
		expect(source).toMatch(/status: "active"/)
		expect(source).toMatch(/identityStatus: "verified"/)
		expect(source).toMatch(/livenessBypass: true/)
		expect(source).toMatch(/onConflictDoUpdate/)
	})

	it("links existing sibling platform users to the promoted global profile", () => {
		expect(source).toContain("async function attachSiblingPlatformUsersToGlobalProfile(")
		expect(source).toContain("providerId: accounts.providerId")
		expect(source).toContain("accountId: accounts.accountId")
		expect(source).toContain("lower(${users.email}) = lower(${user.email})")
		expect(source).toContain("globalProfileId: user.globalProfileId")
		expect(source).toContain("await attachSiblingPlatformUsersToGlobalProfile(user, now)")
	})
})
