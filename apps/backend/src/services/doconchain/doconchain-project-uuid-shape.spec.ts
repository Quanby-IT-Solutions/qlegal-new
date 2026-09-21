import {
	describeUnusableDoconchainProjectId,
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

	describe("says which vendor owns a document rather than describing the string", () => {
		it("names DocuSign, the setting, and both ways out", () => {
			// A real envelope id from the live data, shape-wise.
			const message = describeUnusableDoconchainProjectId("a0af2520-5b1e-4a3c-9f77-1c2d3e4f104d")

			expect(message).toContain("created with DocuSign")
			expect(message).toContain("DOCUMENT_SIGNING_PROVIDER=docusign")
			expect(message).toContain("start a new document")
		})

		it("separates an unrecognised id from the other vendor's", () => {
			const message = describeUnusableDoconchainProjectId("!!not an id!!")

			expect(message).toContain("neither a create-project slug")
			expect(message).not.toContain("created with DocuSign")
		})

		it("stays silent when the id is DocOnChain's own", () => {
			expect(describeUnusableDoconchainProjectId("fXXe0MgbwOdWUKE")).toBeNull()
		})
	})
})
