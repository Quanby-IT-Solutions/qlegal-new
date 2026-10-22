import { describe, expect, it } from "vitest"

import { DOCUMENT_INSTRUMENT_OTHER_VALUE } from "../../legal-templates/lib/document-instrument-options"
import {
	createInitialNotarizationRequestDetails,
	resolveNotarizationDocumentType,
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	validateNotarizationRequestDetails,
} from "./notarization-request-details"

const complete = {
	purposeOfNotarization: "Bank requirement",
	documentTypeSelection: "Contract of Lease",
	customDocumentType: "",
	scheduledNotarizationAt: "2026-10-22T09:00",
}

describe("notarization request document type", () => {
	it("starts with Other unselected and no custom name", () => {
		expect(createInitialNotarizationRequestDetails()).toMatchObject({
			documentTypeSelection: "",
			customDocumentType: "",
		})
	})

	it("keeps a listed document type and ignores leftover custom text", () => {
		const value = {
			...complete,
			documentTypeSelection: "Deed of Donation",
			customDocumentType: "Should not be sent",
		}

		expect(resolveNotarizationDocumentType(value)).toBe("Deed of Donation")
		expect(validateNotarizationRequestDetails(value).valid).toBe(true)
	})

	it("requires a typed name after Other is selected", () => {
		const value = {
			...complete,
			documentTypeSelection: DOCUMENT_INSTRUMENT_OTHER_VALUE,
			customDocumentType: "   ",
		}

		expect(resolveNotarizationDocumentType(value)).toBe("")
		expect(validateNotarizationRequestDetails(value)).toMatchObject({
			valid: false,
			errors: expect.arrayContaining(["Enter the name of your document type."]),
		})
	})

	it("checks each document without requiring the shared appointment", () => {
		const { scheduledNotarizationAt: _appointment, ...document } = complete
		expect(validateNotarizationDocumentDetails(document).valid).toBe(true)
		expect(validateNotarizationAppointment("").valid).toBe(false)
		expect(validateNotarizationAppointment(complete.scheduledNotarizationAt).valid).toBe(true)
	})

	it("sends the typed name for Other and never the internal sentinel", () => {
		const value = {
			...complete,
			documentTypeSelection: DOCUMENT_INSTRUMENT_OTHER_VALUE,
			customDocumentType: "  Deed of Assignment  ",
		}

		expect(resolveNotarizationDocumentType(value)).toBe("Deed of Assignment")
		expect(resolveNotarizationDocumentType(value)).not.toBe(DOCUMENT_INSTRUMENT_OTHER_VALUE)
		expect(validateNotarizationRequestDetails(value).valid).toBe(true)
	})
})
