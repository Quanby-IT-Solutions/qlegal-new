import { attributeDoconchainCredit } from "./attribute-doconchain-credit"

describe("attributeDoconchainCredit", () => {
	it("charges a vault-linked firm to that sub-org", () => {
		expect(
			attributeDoconchainCredit({
				firmId: "firm-1",
				firmName: "Acme Law",
				vaultLinked: true,
			})
		).toEqual({
			creditPool: "sub-org",
			poolKey: "firm-1",
			poolName: "Acme Law",
			enterpriseId: "firm-1",
			enterpriseName: "Acme Law",
		})
	})

	it("charges an in-house enterprise to the parent pool", () => {
		expect(
			attributeDoconchainCredit({
				firmId: "firm-2",
				firmName: "In-house Co",
				vaultLinked: false,
			}).creditPool
		).toBe("parent")
	})

	it("charges an independent notary to the parent pool", () => {
		expect(
			attributeDoconchainCredit({
				firmId: null,
				firmName: null,
				vaultLinked: false,
			})
		).toMatchObject({
			creditPool: "parent",
			enterpriseName: "Independent ENPs",
		})
	})
})
