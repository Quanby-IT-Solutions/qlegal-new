import {
	isDoconchainCreateProjectUuidShape,
	isDoconchainVaultItemUuidShape,
} from "./lib/doconchain-project-uuid-shape"

describe("DocOnChain project vs vault uuid shapes", () => {
	it("treats dashed UUIDs as vault item ids", () => {
		expect(isDoconchainVaultItemUuidShape("9c3b2b1f-8432-8d34-8017-15abc591029a")).toBe(true)
		expect(isDoconchainCreateProjectUuidShape("9c3b2b1f-8432-8d34-8017-15abc591029a")).toBe(false)
	})

	it("treats create-project slugs as project ids", () => {
		expect(isDoconchainCreateProjectUuidShape("fXXe0MgbwOdWUKE")).toBe(true)
		expect(isDoconchainCreateProjectUuidShape("2xPg4MKJCupx2AG")).toBe(true)
		expect(isDoconchainVaultItemUuidShape("fXXe0MgbwOdWUKE")).toBe(false)
	})
})
