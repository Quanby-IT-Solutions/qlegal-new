import { describe, expect, it } from "vitest"

import { CreateDocumentReviewRequestSchema } from "../document-review-requests/document-review-requests.schema.js"
import {
	documentTypeRequiresUnsigned,
	PH_NOTARIAL_DOCUMENT_TYPE_LABELS,
	PH_NOTARIAL_DOCUMENT_TYPE_OPTIONS,
	PH_NOTARIAL_DOCUMENT_TYPES,
	PhDocumentTypeSelectionSchema,
} from "./ph-notarial-document-type.js"

describe("PH notarial document type", () => {
	it("lists exactly the 11 categories in display order", () => {
		expect(PH_NOTARIAL_DOCUMENT_TYPES).toEqual([
			"affidavit",
			"power_of_attorney",
			"deed",
			"contract_agreement",
			"mortgage_security",
			"waiver_release_quitclaim",
			"consent_authorization",
			"certification_sworn_declaration",
			"promissory_note",
			"notarial_will",
			"other",
		])
		expect(PH_NOTARIAL_DOCUMENT_TYPE_OPTIONS.map(option => option.label)).toEqual([
			"Affidavit",
			"Special/General Power of Attorney",
			"Deed (Sale, Donation, Assignment, Extrajudicial Settlement)",
			"Contract/Agreement (Lease, Loan, Employment, MOA/MOU)",
			"Mortgage/Security document (and releases)",
			"Waiver/Release/Quitclaim",
			"Consent/Authorization (e.g. parental travel consent, letter of authority)",
			"Certification/Sworn declaration (Secretary's certificate, board resolution, verification/certification against forum shopping)",
			"Promissory note/Acknowledgment of debt",
			"Notarial will",
			"Other (free text)",
		])
		expect(PH_NOTARIAL_DOCUMENT_TYPE_LABELS.affidavit).toBe("Affidavit")
	})

	it("accepts a listed category and drops a name that is not Other", () => {
		const result = PhDocumentTypeSelectionSchema.safeParse({ phDocumentType: "deed" })
		expect(result.success).toBe(true)
	})

	it("requires a trimmed name of at most 120 characters when the type is Other", () => {
		const empty = PhDocumentTypeSelectionSchema.safeParse({
			phDocumentType: "other",
			documentTypeOther: "   ",
		})
		expect(empty.success).toBe(false)
		if (!empty.success) {
			expect(empty.error.issues[0]?.message).toBe("Enter the name of your document type.")
		}

		const named = PhDocumentTypeSelectionSchema.safeParse({
			phDocumentType: "other",
			documentTypeOther: "  Deed of Assignment  ",
		})
		expect(named.success).toBe(true)
		if (named.success) expect(named.data.documentTypeOther).toBe("Deed of Assignment")

		const tooLong = PhDocumentTypeSelectionSchema.safeParse({
			phDocumentType: "other",
			documentTypeOther: "a".repeat(121),
		})
		expect(tooLong.success).toBe(false)
	})

	it("requires affidavits and sworn declarations to stay unsigned", () => {
		expect(documentTypeRequiresUnsigned({ phDocumentType: "affidavit" })).toBe(true)
		expect(
			documentTypeRequiresUnsigned({ phDocumentType: "certification_sworn_declaration" })
		).toBe(true)
		expect(
			documentTypeRequiresUnsigned({
				phDocumentType: "other",
				documentTypeOther: "Joint tenant affidavit of death",
			})
		).toBe(true)
		expect(documentTypeRequiresUnsigned({ documentType: "Sworn statement of assets" })).toBe(true)
		expect(documentTypeRequiresUnsigned({ documentType: "Deposition of Maria Cruz" })).toBe(true)
		expect(
			documentTypeRequiresUnsigned({
				documentType: "Verification and Certification Against Forum Shopping",
			})
		).toBe(true)
		expect(documentTypeRequiresUnsigned({ documentType: "Petition for a driver's license" })).toBe(
			true
		)
		expect(documentTypeRequiresUnsigned({ documentType: "Driver's license application" })).toBe(
			true
		)
		expect(documentTypeRequiresUnsigned({ phDocumentType: "deed" })).toBe(false)
		expect(documentTypeRequiresUnsigned({ documentType: "Deed of Absolute Sale" })).toBe(false)
		expect(
			documentTypeRequiresUnsigned({
				phDocumentType: "affidavit",
				documentType: "Deed of Absolute Sale",
			})
		).toBe(false)
	})

	it("rejects an already-signed affidavit on the create-upload API", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit",
			appointmentPurpose: "notarization",
			documents: [
				{
					fileObjectId: "file-1",
					phDocumentType: "affidavit",
					documentType: "Affidavit",
					signingDetails: {
						mode: "pre_signed",
						partyStructure: "individual",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Ana Cruz",
								signingStatus: "pre_signed",
								signedAt: "2026-10-01",
								signedLocation: "Manila",
							},
						],
					},
				},
			],
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.some(issue => /must be unsigned/i.test(issue.message))).toBe(true)
		}
	})

	it("rejects an unknown category on the create-upload API", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1", phDocumentType: "notarized_poem" }],
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.map(issue => issue.path.join("."))).toContain(
				"documents.0.phDocumentType"
			)
			expect(result.error.issues.some(issue => issue.message === "Invalid document type.")).toBe(
				true
			)
		}
	})

	it("rejects Other without a name and a name on a listed category", () => {
		const missingName = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1", phDocumentType: "other" }],
		})
		expect(missingName.success).toBe(false)

		const extraName = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [
				{
					fileObjectId: "file-1",
					phDocumentType: "affidavit",
					documentTypeOther: "Affidavit of Loss",
				},
			],
		})
		expect(extraName.success).toBe(false)

		const accepted = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [
				{
					fileObjectId: "file-1",
					phDocumentType: "other",
					documentTypeOther: "  Special power for travel  ",
				},
			],
		})
		expect(accepted.success).toBe(true)
		if (accepted.success) {
			expect(accepted.data.documents[0]?.documentTypeOther).toBe("Special power for travel")
		}
	})
})
