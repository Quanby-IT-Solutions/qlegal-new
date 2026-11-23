import { describe, expect, it } from "vitest"

import { notarialActRequiresUnsigned } from "@repo/contracts"

import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
} from "@/features/legal-templates/lib/document-instrument-options"
import { defaultCopyRequestVerification } from "@/features/legal-templates/types"

import {
	autofillPlansMatch,
	copyEligibleNotarizationDetails,
	createInitialNotarizationDocumentDetails,
	createInitialNotarizationRequestDetails,
	NOTARIZATION_DOCUMENT_TYPE_OPTIONS,
	NOTARIZATION_DOCUMENT_TYPE_OTHER_VALUE,
	notarizationDocumentDetailsFieldErrors,
	notarizationDocumentTypeOptionsFor,
	noteNewlyAddedUploadIds,
	planNotarizationDetailsAutofill,
	propagateAutofillDetailsWhileEnabled,
	resolveNotarizationDocumentDetails,
	resolveNotarizationDocumentType,
	resolvePersistedNotarizationDocumentType,
	seedNewlyAddedDocumentDetails,
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	validateNotarizationRequestDetails,
	type NotarizationDocumentDetails,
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
		expect(clientNames).toContain("Affidavits")
		expect(clientNames).toContain("Powers of Attorney (POAs)")
		expect(DOCUMENT_INSTRUMENT_OPTIONS.at(-1)?.label).toBe("Others")
		expect(NOTARIZATION_DOCUMENT_TYPE_OPTIONS.at(-1)?.label).toBe("Others")
	})

	it("persists a catalog name with its mapped category", () => {
		const value = { ...complete, documentTypeSelection: "Affidavits" }
		expect(resolvePersistedNotarizationDocumentType(value)).toEqual({
			phDocumentType: "affidavit",
			documentType: "Affidavits",
		})
		expect(validateNotarizationDocumentDetails(value).valid).toBe(true)
		expect(notarialActRequiresUnsigned(value.notarizationType)).toBe(false)
	})

	it("requires unsigned only when the notarial act is Jurat", () => {
		expect(
			notarialActRequiresUnsigned({ ...complete, notarizationType: "jurat" }.notarizationType)
		).toBe(true)
		expect(
			notarialActRequiresUnsigned(
				{ ...complete, documentTypeSelection: "Powers of Attorney (POAs)" }.notarizationType
			)
		).toBe(false)
	})

	it("keeps a legacy broad category or removed catalog name visible and valid", () => {
		const value = { ...complete, documentTypeSelection: "certification_sworn_declaration" }
		expect(notarizationDocumentTypeOptionsFor(value.documentTypeSelection)).toContainEqual(
			expect.objectContaining({ value: "certification_sworn_declaration" })
		)
		expect(validateNotarizationDocumentDetails(value).valid).toBe(true)
		expect(notarialActRequiresUnsigned(value.notarizationType)).toBe(false)
		expect(notarizationDocumentTypeOptionsFor("Affidavits")).toBe(
			NOTARIZATION_DOCUMENT_TYPE_OPTIONS
		)
		expect(notarizationDocumentTypeOptionsFor("Affidavit of Loss")).toContainEqual(
			expect.objectContaining({ value: "Affidavit of Loss", label: "Affidavit of Loss" })
		)
		expect(
			validateNotarizationDocumentDetails({
				...complete,
				documentTypeSelection: "Affidavit of Loss",
			}).valid
		).toBe(true)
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

function autofillDetails(
	overrides: Partial<NotarizationDocumentDetails> = {}
): NotarizationDocumentDetails {
	return { ...createInitialNotarizationDocumentDetails(), ...overrides }
}

const autofillDocs = [
	{ fileObjectId: "doc-1", displayName: "one.pdf" },
	{ fileObjectId: "doc-2", displayName: "two.pdf" },
	{ fileObjectId: "doc-3", displayName: null },
]

describe("notarization details autofill (QUA-380)", () => {
	it("copies the four eligible fields into independent objects and leaves an absent source key absent", () => {
		const source = autofillDetails({
			documentTypeSelection: "other",
			customDocumentType: "MOA",
			notarizationType: "jurat",
			purposeOfNotarization: "Bank requirement",
		})
		const dest = autofillDetails({
			documentTypeSelection: "Deed of Absolute Sale",
			purposeOfNotarization: "Keep me",
		})
		const stored = { "doc-1": source, "doc-2": dest }
		const plan = planNotarizationDetailsAutofill(autofillDocs.slice(0, 2), stored)
		expect(plan).not.toBeNull()
		if (!plan) return
		expect(plan.nextDetails["doc-1"]).toBe(source)
		expect(plan.nextDetails["doc-2"]).toEqual(source)
		expect(plan.nextDetails["doc-2"]).not.toBe(source)
		expect(plan.nextDetails["doc-2"]).not.toBe(plan.source)
		plan.nextDetails["doc-2"]!.purposeOfNotarization = "mutated"
		expect(dest.purposeOfNotarization).toBe("Keep me")
		expect(source.purposeOfNotarization).toBe("Bank requirement")
		expect(stored["doc-2"]).toBe(dest)

		const absentSource = { "doc-2": dest }
		const absentPlan = planNotarizationDetailsAutofill(autofillDocs.slice(0, 2), absentSource)
		expect(absentPlan?.nextDetails["doc-1"]).toBeUndefined()
		expect(absentPlan?.nextDetails["doc-2"]).toEqual(createInitialNotarizationDocumentDetails())
		expect(absentPlan?.source).not.toBe(createInitialNotarizationDocumentDetails())
	})

	it("treats the default acknowledgment as a real nonempty value and skips empty dest fields", () => {
		const source = autofillDetails({
			documentTypeSelection: "Affidavits",
			notarizationType: "jurat",
			purposeOfNotarization: "Court",
		})
		const plan = planNotarizationDetailsAutofill(autofillDocs.slice(0, 2), { "doc-1": source })
		expect(plan?.overwrites.map(row => row.field)).toEqual(["notarizationType"])
		expect(plan?.overwrites[0]).toMatchObject({
			documentName: "two.pdf",
			label: "Notarial act / request",
			fromLabel: "Acknowledgment",
			toLabel: "Jurat",
		})
		expect(plan?.nextDetails["doc-2"]?.documentTypeSelection).toBe("Affidavits")
		expect(plan?.nextDetails["doc-2"]?.purposeOfNotarization).toBe("Court")
	})

	it("keeps each file's Copy Request letter when eligible fields are overwritten", () => {
		const source = autofillDetails({
			purposeOfNotarization: "Bank requirement",
			copyRequest: {
				...defaultCopyRequestVerification,
				requestingPartyName: "Source Party",
			},
		})
		const dest = autofillDetails({
			purposeOfNotarization: "Keep me",
			copyRequest: {
				...defaultCopyRequestVerification,
				requestingPartyName: "Dest Party Only",
			},
		})
		const plan = planNotarizationDetailsAutofill(autofillDocs.slice(0, 2), {
			"doc-1": source,
			"doc-2": dest,
		})
		expect(plan?.nextDetails["doc-1"]?.copyRequest?.requestingPartyName).toBe("Source Party")
		expect(plan?.nextDetails["doc-2"]?.copyRequest?.requestingPartyName).toBe("Dest Party Only")
		expect(plan?.nextDetails["doc-2"]?.purposeOfNotarization).toBe("Bank requirement")
	})

	it("does not list a destination value that matches after trim, and still copies the source text", () => {
		const source = autofillDetails({ purposeOfNotarization: "Bank requirement" })
		const dest = autofillDetails({ purposeOfNotarization: "Bank requirement " })
		const plan = planNotarizationDetailsAutofill(autofillDocs.slice(0, 2), {
			"doc-1": source,
			"doc-2": dest,
		})
		expect(plan?.overwrites).toEqual([])
		expect(plan?.nextDetails["doc-2"]?.purposeOfNotarization).toBe("Bank requirement")
	})

	it("keeps an over-long Other name and the existing per-file validation", () => {
		const source = autofillDetails({
			documentTypeSelection: "other",
			customDocumentType: "a".repeat(121),
			purposeOfNotarization: "Bank requirement",
		})
		const copied = copyEligibleNotarizationDetails(source)
		expect(copied.customDocumentType).toHaveLength(121)
		expect(validateNotarizationDocumentDetails(copied).errors).toContain(
			"Document type name must be 120 characters or fewer."
		)
		expect(
			notarialActRequiresUnsigned(
				autofillDetails({ documentTypeSelection: "Affidavits" }).notarizationType
			)
		).toBe(false)
		expect(
			notarialActRequiresUnsigned(
				autofillDetails({
					documentTypeSelection: "Affidavits",
					notarizationType: "jurat",
				}).notarizationType
			)
		).toBe(true)
	})

	it("does not reseed an absent first entry or existing ids after remove and reorder", () => {
		const first = noteNewlyAddedUploadIds(new Set(), ["doc-1", "doc-2"])
		expect(first.addedIds).toEqual(["doc-1", "doc-2"])
		const removed = noteNewlyAddedUploadIds(first.seen, ["doc-2"])
		expect(removed.addedIds).toEqual([])
		const reordered = noteNewlyAddedUploadIds(removed.seen, ["doc-2", "doc-1"])
		expect(reordered.addedIds).toEqual([])
		const untouched = {}
		const source = resolveNotarizationDocumentDetails(untouched, "doc-2")
		expect(source).toEqual(createInitialNotarizationDocumentDetails())
		expect(untouched).toEqual({})
		const seeded = seedNewlyAddedDocumentDetails({
			autofillEnabled: true,
			sourceId: "doc-2",
			source,
			addedIds: reordered.addedIds,
			detailsByFile: untouched,
		})
		expect(seeded).toBe(untouched)
	})

	it("seeds only a newly added id from the resolved source and leaves absent existing ids alone", () => {
		const seen = noteNewlyAddedUploadIds(new Set(), ["doc-1", "doc-2"]).seen
		const added = noteNewlyAddedUploadIds(seen, ["doc-1", "doc-2", "doc-3"])
		expect(added.addedIds).toEqual(["doc-3"])
		const details = {
			"doc-2": autofillDetails({ purposeOfNotarization: "Already stored" }),
		}
		const source = resolveNotarizationDocumentDetails(details, "doc-1")
		const next = seedNewlyAddedDocumentDetails({
			autofillEnabled: true,
			sourceId: "doc-1",
			source,
			addedIds: added.addedIds,
			detailsByFile: details,
		})
		expect(next["doc-1"]).toBeUndefined()
		expect(next["doc-2"]?.purposeOfNotarization).toBe("Already stored")
		expect(next["doc-3"]).toEqual(source)
		expect(next["doc-3"]).not.toBe(source)
		expect(
			seedNewlyAddedDocumentDetails({
				autofillEnabled: false,
				sourceId: "doc-1",
				source,
				addedIds: added.addedIds,
				detailsByFile: details,
			})
		).toBe(details)
	})

	it("invalidates a preview when the source, destination, or file order changed", () => {
		const source = autofillDetails({
			notarizationType: "jurat",
			purposeOfNotarization: "Court",
		})
		const dest = autofillDetails({ purposeOfNotarization: "Keep me" })
		const documents = autofillDocs.slice(0, 2)
		const preview = planNotarizationDetailsAutofill(documents, { "doc-1": source, "doc-2": dest })
		expect(preview).not.toBeNull()
		if (!preview) return
		expect(autofillPlansMatch(preview, preview)).toBe(true)
		const changedSource = planNotarizationDetailsAutofill(documents, {
			"doc-1": { ...source, purposeOfNotarization: "Changed" },
			"doc-2": dest,
		})
		const changedDest = planNotarizationDetailsAutofill(documents, {
			"doc-1": source,
			"doc-2": { ...dest, purposeOfNotarization: "Edited" },
		})
		const reordered = planNotarizationDetailsAutofill(
			[
				{ fileObjectId: "doc-2", displayName: "two.pdf" },
				{ fileObjectId: "doc-1", displayName: "one.pdf" },
			],
			{ "doc-1": source, "doc-2": dest }
		)
		expect(changedSource && autofillPlansMatch(preview, changedSource)).toBe(false)
		expect(changedDest && autofillPlansMatch(preview, changedDest)).toBe(false)
		expect(reordered && autofillPlansMatch(preview, reordered)).toBe(false)
		expect(planNotarizationDetailsAutofill(documents.slice(0, 1), {})).toBeNull()
	})

	it("propagates first-document details onto untouched pages while autofill stays on", () => {
		const source = autofillDetails({
			documentTypeSelection: "Affidavits",
			notarizationType: "jurat",
			purposeOfNotarization: "Court",
		})
		const filled = propagateAutofillDetailsWhileEnabled({
			autofillEnabled: true,
			documents: autofillDocs.slice(0, 2),
			detailsByFile: { "doc-1": source },
		})
		expect(filled.detailsByFile["doc-2"]).toEqual(source)
		expect(filled.detailsByFile["doc-2"]).not.toBe(source)
		expect(filled.lastMirroredSource).toEqual(source)

		const mirrored = autofillDetails({ purposeOfNotarization: "Bank requirement" })
		const progressive = propagateAutofillDetailsWhileEnabled({
			autofillEnabled: true,
			documents: autofillDocs.slice(0, 2),
			detailsByFile: {
				"doc-1": source,
				"doc-2": mirrored,
			},
			lastMirroredSource: mirrored,
		})
		expect(progressive.detailsByFile["doc-2"]).toEqual(source)

		const snapshot = autofillDetails({ purposeOfNotarization: "Snapshot" })
		const afterSourceEdit = propagateAutofillDetailsWhileEnabled({
			autofillEnabled: true,
			documents: autofillDocs.slice(0, 2),
			detailsByFile: {
				"doc-1": autofillDetails({ purposeOfNotarization: "Latest" }),
				"doc-2": snapshot,
			},
			pinnedIds: new Set(["doc-2"]),
		})
		expect(afterSourceEdit.detailsByFile["doc-2"]?.purposeOfNotarization).toBe("Snapshot")

		const partialDest = autofillDetails({ documentTypeSelection: "Affidavits" })
		const fillsEmptyOnly = propagateAutofillDetailsWhileEnabled({
			autofillEnabled: true,
			documents: autofillDocs.slice(0, 2),
			detailsByFile: {
				"doc-1": source,
				"doc-2": partialDest,
			},
		})
		expect(fillsEmptyOnly.detailsByFile["doc-2"]).toEqual({
			...partialDest,
			purposeOfNotarization: "Court",
			customDocumentType: "",
		})
		expect(fillsEmptyOnly.detailsByFile["doc-2"]?.notarizationType).toBe("acknowledgment")
	})
})
