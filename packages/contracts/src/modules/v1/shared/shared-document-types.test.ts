import { describe, expect, it } from "vitest"

import { documentTypeRequiresUnsigned } from "./ph-notarial-document-type.js"
import {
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

	it("keeps the jurat must-be-unsigned rule for jurat names", () => {
		for (const entry of SHARED_DOCUMENT_TYPES) {
			const unsigned = documentTypeRequiresUnsigned({
				phDocumentType: entry.phDocumentType,
				documentType: entry.name,
			})
			const jurat =
				entry.phDocumentType === "affidavit" ||
				entry.phDocumentType === "certification_sworn_declaration"
			expect({ name: entry.name, unsigned }).toEqual({ name: entry.name, unsigned: jurat })
		}
	})
})
