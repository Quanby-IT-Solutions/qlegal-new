import { describe, expect, it } from "vitest"

import {
	createInitialNotarizationRequestDetails,
	validateNotarizationRequestDetails,
} from "./notarization-request-details"

describe("notarization request details", () => {
	it("requires purpose, document type, and appointment time", () => {
		expect(validateNotarizationRequestDetails(createInitialNotarizationRequestDetails())).toEqual({
			valid: false,
			errors: [
				"Enter the purpose of notarization.",
				"Enter the document type.",
				"Choose the notarization appointment time.",
			],
		})
	})

	it("keeps the appointment time as a separate field", () => {
		const value = {
			purposeOfNotarization: "Affidavit for school enrollment",
			documentType: "Affidavit",
			scheduledNotarizationAt: "2026-10-20T10:30",
		}
		expect(validateNotarizationRequestDetails(value).valid).toBe(true)
		expect(value.scheduledNotarizationAt).not.toBe("2026-10-15")
	})
})
