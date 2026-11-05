import { describe, expect, it } from "vitest"

import {
	createInitialNotarizationRequestDetails,
	resolveNotarizationDocumentType,
	resolvePersistedNotarizationDocumentType,
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	validateNotarizationRequestDetails,
} from "./notarization-request-details"

const complete = {
	purposeOfNotarization: "Bank requirement",
	documentTypeSelection: "contract_agreement",
	customDocumentType: "",
	notarizationType: "acknowledgment" as const,
	scheduledNotarizationAt: "2099-10-22T09:00",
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
			documentTypeSelection: "deed",
			customDocumentType: "Should not be sent",
		}

		expect(resolveNotarizationDocumentType(value)).toBe(
			"Deed (Sale, Donation, Assignment, Extrajudicial Settlement)"
		)
		expect(resolvePersistedNotarizationDocumentType(value)).toEqual({
			phDocumentType: "deed",
			documentType: "Deed (Sale, Donation, Assignment, Extrajudicial Settlement)",
		})
		expect(validateNotarizationRequestDetails(value).valid).toBe(true)
	})

	it("requires a typed name after Other is selected", () => {
		const value = {
			...complete,
			documentTypeSelection: "other",
			customDocumentType: "   ",
		}

		expect(resolveNotarizationDocumentType(value)).toBe("")
		expect(resolvePersistedNotarizationDocumentType(value)).toBeNull()
		expect(validateNotarizationRequestDetails(value)).toMatchObject({
			valid: false,
			errors: expect.arrayContaining(["Enter the name of your document type."]),
		})
	})

	it("checks each document without requiring the shared appointment", () => {
		const document = {
			purposeOfNotarization: complete.purposeOfNotarization,
			documentTypeSelection: complete.documentTypeSelection,
			customDocumentType: complete.customDocumentType,
			notarizationType: complete.notarizationType,
		}
		expect(validateNotarizationDocumentDetails(document).valid).toBe(true)
		expect(validateNotarizationAppointment("").valid).toBe(false)
		expect(validateNotarizationAppointment(complete.scheduledNotarizationAt).valid).toBe(true)
		expect(validateNotarizationAppointment("2026-10-13T08:59").errors).toEqual([
			"Choose an appointment time that hasn't passed yet.",
		])
	})

	it("sends the typed name for Other and never the category key", () => {
		const value = {
			...complete,
			documentTypeSelection: "other",
			customDocumentType: "  Deed of Assignment  ",
		}

		expect(resolveNotarizationDocumentType(value)).toBe("Deed of Assignment")
		expect(resolvePersistedNotarizationDocumentType(value)).toEqual({
			phDocumentType: "other",
			documentType: "Deed of Assignment",
			documentTypeOther: "Deed of Assignment",
		})
		expect(validateNotarizationRequestDetails(value).valid).toBe(true)
	})

	it("rejects a free-text name longer than 120 characters", () => {
		const value = {
			...complete,
			documentTypeSelection: "other",
			customDocumentType: "a".repeat(121),
		}
		expect(validateNotarizationDocumentDetails(value).errors).toContain(
			"Document type name must be 120 characters or fewer."
		)
	})
})
