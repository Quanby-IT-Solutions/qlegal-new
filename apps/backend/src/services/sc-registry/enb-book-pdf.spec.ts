import type { RegistryAct } from "@repo/contracts"

import { joinEnpRemarks } from "./enp-remarks"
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

describe("joinEnpRemarks", () => {
	it("prints the remark chosen on a zero-fee quote", () => {
		expect(joinEnpRemarks("-", 0, "Re-notarization after the notary's own error")).toBe(
			"Re-notarization after the notary's own error"
		)
	})

	it("puts the zero-fee remark before a not-completed note", () => {
		expect(joinEnpRemarks("Incomplete", 0, "Re-notarization after the notary's own error")).toBe(
			"Re-notarization after the notary's own error. Incomplete"
		)
	})

	it("does not invent a remark for a paid row", () => {
		expect(joinEnpRemarks("-", 110, "Re-notarization after the notary's own error")).toBe("-")
	})
})
