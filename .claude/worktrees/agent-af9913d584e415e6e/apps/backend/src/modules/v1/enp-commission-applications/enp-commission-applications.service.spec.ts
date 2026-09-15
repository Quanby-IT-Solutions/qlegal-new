import { readFileSync } from "node:fs"
import path from "node:path"

describe("EnpCommissionApplicationsService source contract", () => {
	const source = readFileSync(
		path.join(__dirname, "enp-commission-applications.service.ts"),
		"utf8"
	)

	it("serializes application timestamps to contract strings", () => {
		expect(source).toContain("createdAt: dateToIsoOrEpoch(row.createdAt)")
		expect(source).toContain("updatedAt: dateToIsoOrEpoch(row.updatedAt)")
		expect(source).not.toContain("createdAt: row.createdAt")
		expect(source).not.toContain("updatedAt: row.updatedAt")
	})

	it("rejects mutators when Commission Applications module is disabled", () => {
		expect(source).toContain("assertCommissionApplicationsModuleEnabled")
	})

	it("requires attestation templates before granting a notary commission", () => {
		expect(source).toContain("assertCommissionApprovalTemplatesReady")
		expect(source.indexOf("assertCommissionApprovalTemplatesReady")).toBeLessThan(
			source.indexOf("tx.insert(enpCommissions)")
		)
	})
})
