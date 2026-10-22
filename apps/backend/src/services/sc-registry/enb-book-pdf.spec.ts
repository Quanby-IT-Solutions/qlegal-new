import type { RegistryAct } from "@repo/contracts"

import { requestPurposes } from "./request-purposes"

function act(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		purposeOfNotarization: null,
		enbAccessRequests: [],
		...overrides,
	} as RegistryAct
}

describe("requestPurposes", () => {
	it("prints the upload purpose when the entry has no ENB request", () => {
		expect(requestPurposes(act({ purposeOfNotarization: "Bank requirement" }))).toBe(
			"Bank requirement"
		)
	})

	it("prints the upload purpose before an inspect or copy purpose", () => {
		expect(
			requestPurposes(
				act({
					purposeOfNotarization: "Bank requirement",
					enbAccessRequests: [
						{
							lawfulPurpose: "Inspect the entry",
							enbComplianceForm: null,
						},
					] as RegistryAct["enbAccessRequests"],
				})
			)
		).toBe("Bank requirement | Inspect the entry")
	})

	it("keeps a dash when neither purpose is recorded", () => {
		expect(requestPurposes(act())).toBe("-")
	})
})
