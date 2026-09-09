import {
	isDoconchainCreateProjectUuidShape,
	isDoconchainVaultItemUuidShape,
	shouldSkipDoconchainProjectHttp,
} from "./lib/doconchain-project-uuid-shape"

describe("DocOnChain project vs vault uuid shapes", () => {
	it("treats dashed UUIDs as vault item ids", () => {
		expect(isDoconchainVaultItemUuidShape("9c3b2b1f-8432-8d34-8017-15abc591029a")).toBe(true)
		expect(isDoconchainCreateProjectUuidShape("9c3b2b1f-8432-8d34-8017-15abc591029a")).toBe(false)
		expect(shouldSkipDoconchainProjectHttp("9c3b2b1f-8432-8d34-8017-15abc591029a")).toBe(true)
	})

	it("treats create-project slugs as project ids", () => {
		expect(isDoconchainCreateProjectUuidShape("fXXe0MgbwOdWUKE")).toBe(true)
		expect(isDoconchainCreateProjectUuidShape("2xPg4MKJCupx2AG")).toBe(true)
		expect(isDoconchainCreateProjectUuidShape("20Lm58e1A3Dakgr")).toBe(true)
		expect(isDoconchainVaultItemUuidShape("fXXe0MgbwOdWUKE")).toBe(false)
		expect(shouldSkipDoconchainProjectHttp("fXXe0MgbwOdWUKE")).toBe(false)
	})

	it("rejects long opaque blobs that caused DocOnChain E_ROUTE_NOT_FOUND loops", () => {
		const garbage = "CBJCHBCAABAA8ZDa6ZvcfEleQ6ohjtHCCD17JZuX2ZKk"
		expect(garbage.length).toBeGreaterThan(32)
		expect(isDoconchainCreateProjectUuidShape(garbage)).toBe(false)
		expect(shouldSkipDoconchainProjectHttp(garbage)).toBe(true)
	})

	it("rejects empty and too-short ids", () => {
		expect(isDoconchainCreateProjectUuidShape("")).toBe(false)
		expect(isDoconchainCreateProjectUuidShape("short")).toBe(false)
		expect(shouldSkipDoconchainProjectHttp("")).toBe(true)
	})
})
