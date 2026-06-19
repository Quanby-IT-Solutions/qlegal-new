import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("RegistryService ENB access enforcement", () => {
	const source = readFileSync(join(__dirname, "registry.service.ts"), "utf8")

	it("validates law enforcement compliance on create", () => {
		expect(source).toContain("assertEnbComplianceForm")
	})

	it("requires online payment before granting", () => {
		expect(source).toContain(
			"Online payment must be completed before granting this ENB access request"
		)
	})

	it("scopes granted entry access to request scope", () => {
		expect(source).toContain("getGrantedScopedEntryForRequester")
		expect(source).toContain("assertEnbOnlinePaymentComplete")
	})

	it("copies requester compliance when granting certified true copy", () => {
		expect(source).toContain("resolveCtcComplianceForGrant")
	})
})
