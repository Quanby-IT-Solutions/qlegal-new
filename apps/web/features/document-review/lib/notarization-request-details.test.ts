import { describe, expect, it } from "vitest"

import { documentTypeRequiresUnsigned } from "@repo/contracts"

import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
} from "@/features/legal-templates/lib/document-instrument-options"

import {
	createInitialNotarizationRequestDetails,
	NOTARIZATION_DOCUMENT_TYPE_OPTIONS,
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	notarizationDocumentDetailsFieldErrors,
	notarizationDocumentTypeOptionsFor,
	notarizationDocumentTypeUnsignedInput,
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
			errors: expect.arrayContaining(["This field is required."]),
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
		expect(validateNotarizationAppointment("")).toMatchObject({
			valid: false,
			errors: ["This field is required."],
		})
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

describe("shared Document Type catalog (QUA-304)", () => {
	it("offers the same names as the ENP Send quote list", () => {
		const enpNames = DOCUMENT_INSTRUMENT_OPTIONS.filter(
			o => o.value !== DOCUMENT_INSTRUMENT_OTHER_VALUE
		).map(o => o.label)
		const clientNames = NOTARIZATION_DOCUMENT_TYPE_OPTIONS.filter(
			o => o.value !== NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE
		).map(o => o.label)
		expect(clientNames).toEqual(enpNames)
		expect(clientNames).toContain("Omnibus Sworn Statement")
	})

	it("persists a catalog name with its mapped category", () => {
		const value = { ...complete, documentTypeSelection: "Affidavit of Loss" }
		expect(resolvePersistedNotarizationDocumentType(value)).toEqual({
			phDocumentType: "affidavit",
			documentType: "Affidavit of Loss",
		})
		expect(validateNotarizationDocumentDetails(value).valid).toBe(true)
		expect(documentTypeRequiresUnsigned(notarizationDocumentTypeUnsignedInput(value))).toBe(true)
	})

	it("does not flag non-jurat catalog names as must-be-unsigned", () => {
		const value = { ...complete, documentTypeSelection: "Special Power of Attorney" }
		expect(documentTypeRequiresUnsigned(notarizationDocumentTypeUnsignedInput(value))).toBe(false)
	})

	it("keeps a legacy broad category visible and valid", () => {
		const value = { ...complete, documentTypeSelection: "certification_sworn_declaration" }
		expect(notarizationDocumentTypeOptionsFor(value.documentTypeSelection)).toContainEqual(
			expect.objectContaining({ value: "certification_sworn_declaration" })
		)
		expect(validateNotarizationDocumentDetails(value).valid).toBe(true)
		expect(documentTypeRequiresUnsigned(notarizationDocumentTypeUnsignedInput(value))).toBe(true)
		expect(notarizationDocumentTypeOptionsFor("Affidavit of Loss")).toBe(
			NOTARIZATION_DOCUMENT_TYPE_OPTIONS
		)
	})
})

describe("notarizationDocumentDetailsFieldErrors (QUA-309 / FEAT-018)", () => {
	it("marks every empty required field", () => {
		expect(
			notarizationDocumentDetailsFieldErrors({
				purposeOfNotarization: "",
				documentTypeSelection: "",
				customDocumentType: "",
				notarizationType: "acknowledgment",
			})
		).toEqual({
			purposeOfNotarization: "This field is required.",
			documentTypeSelection: "This field is required.",
		})
	})

	it("clears a field error once that field is filled", () => {
		expect(
			notarizationDocumentDetailsFieldErrors({
				purposeOfNotarization: "Bank requirement",
				documentTypeSelection: "",
				customDocumentType: "",
				notarizationType: "acknowledgment",
			})
		).toEqual({
			documentTypeSelection: "This field is required.",
		})
	})
})
