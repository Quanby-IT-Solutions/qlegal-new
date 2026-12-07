import { describe, expect, it } from "vitest"

import { documentTypeRequiresUnsigned } from "./ph-notarial-document-type.js"
import {
	certificateInstrumentForDocumentType,
	findSharedDocumentType,
	persistedFieldsForSharedDocumentType,
	SHARED_DOCUMENT_TYPE_NAMES,
	SHARED_DOCUMENT_TYPES,
} from "./shared-document-types.js"

describe("shared document type catalog (QUA-304)", () => {
	it("has unique names", () => {
		expect(new Set(SHARED_DOCUMENT_TYPE_NAMES).size).toBe(SHARED_DOCUMENT_TYPE_NAMES.length)
	})

	it("lists the recommended categories in display order", () => {
		expect(SHARED_DOCUMENT_TYPE_NAMES).toEqual([
			"Powers of Attorney (POAs)",
			"Sworn Statements",
			"Real Estate Deeds",
			"Contract Affecting Land",
			"Mortgage Documents",
			"Bid Security",
			"Lien Releases",
			"Business Contracts",
			"Agreements & Waivers",
			"Life & Annuity Claims",
			"Consent Forms",
			"Affidavits",
			"Lease Agreements",
			"Loan Documents",
			"Medical Documents",
		])
	})

	it("finds names case-insensitively, including legacy catalog titles", () => {
		expect(findSharedDocumentType("  affidavits ")?.name).toBe("Affidavits")
		expect(findSharedDocumentType("  affidavit of loss ")?.name).toBe("Affidavit of Loss")
		expect(findSharedDocumentType("Contract/Agreement")).toBeNull()
	})

	it("persists Other-mapped names as free text", () => {
		expect(persistedFieldsForSharedDocumentType("Medical Documents")).toEqual({
			phDocumentType: "other",
			documentType: "Medical Documents",
			documentTypeOther: "Medical Documents",
		})
		expect(persistedFieldsForSharedDocumentType("Real Estate Deeds")).toEqual({
			phDocumentType: "deed",
			documentType: "Real Estate Deeds",
		})
	})

	it("does not force unsigned from document names alone (only Jurat act does)", () => {
		for (const entry of SHARED_DOCUMENT_TYPES) {
			expect(
				documentTypeRequiresUnsigned({
					phDocumentType: entry.phDocumentType,
					documentType: entry.name,
				})
			).toBe(false)
		}
	})

	it("selects the land certificate for Contract Affecting Land only", () => {
		expect(certificateInstrumentForDocumentType("Contract Affecting Land")).toBe(
			"CONTRACT_AFFECTING_LAND"
		)
		expect(certificateInstrumentForDocumentType("  contract affecting land ")).toBe(
			"CONTRACT_AFFECTING_LAND"
		)
		// The legacy catalog title that already named it.
		expect(
			certificateInstrumentForDocumentType("Deed of Absolute Sale (Contract Affecting Land)")
		).toBe("CONTRACT_AFFECTING_LAND")
		expect(persistedFieldsForSharedDocumentType("Contract Affecting Land")).toEqual({
			phDocumentType: "deed",
			documentType: "Contract Affecting Land",
		})
		for (const name of ["Real Estate Deeds", "Deed of Absolute Sale", "Lease Agreements", ""]) {
			expect(certificateInstrumentForDocumentType(name), name).toBeNull()
		}
		expect(certificateInstrumentForDocumentType(null)).toBeNull()
		const instruments = SHARED_DOCUMENT_TYPES.filter(
			entry => certificateInstrumentForDocumentType(entry.name) !== null
		).map(entry => entry.name)
		expect(instruments).toEqual(["Contract Affecting Land"])
	})
})
