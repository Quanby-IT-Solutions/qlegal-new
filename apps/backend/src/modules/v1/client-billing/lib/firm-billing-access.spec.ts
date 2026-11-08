import { enpCanUseBillingAccount, isFirmSharedBillingAccount } from "./firm-billing-access"

describe("firm billing access", () => {
	it("allows solo ENP personal company accounts", () => {
		expect(
			enpCanUseBillingAccount({
				enpUserId: "enp-1",
				account: { enpUserId: "enp-1", workspaceSubOrgId: "personal-1" },
				managedFirmSubOrgId: null,
			})
		).toBe(true)
	})

	it("rejects another ENP's personal company", () => {
		expect(
			enpCanUseBillingAccount({
				enpUserId: "enp-1",
				account: { enpUserId: "enp-2", workspaceSubOrgId: "personal-2" },
				managedFirmSubOrgId: null,
			})
		).toBe(false)
	})

	it("allows firm ENPs to use firm-shared companies", () => {
		expect(
			enpCanUseBillingAccount({
				enpUserId: "enp-1",
				account: { enpUserId: null, workspaceSubOrgId: "firm-1" },
				managedFirmSubOrgId: "firm-1",
			})
		).toBe(true)
	})

	it("rejects firm-shared companies from another firm", () => {
		expect(
			enpCanUseBillingAccount({
				enpUserId: "enp-1",
				account: { enpUserId: null, workspaceSubOrgId: "firm-other" },
				managedFirmSubOrgId: "firm-1",
			})
		).toBe(false)
	})

	it("detects firm-shared ownership", () => {
		expect(isFirmSharedBillingAccount({ enpUserId: null, workspaceSubOrgId: "firm-1" })).toBe(
			true
		)
		expect(
			isFirmSharedBillingAccount({ enpUserId: "enp-1", workspaceSubOrgId: "firm-1" })
		).toBe(false)
	})
})
