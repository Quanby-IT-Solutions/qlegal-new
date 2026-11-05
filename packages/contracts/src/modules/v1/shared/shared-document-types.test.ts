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

	it("finds names case-insensitively", () => {
		expect(findSharedDocumentType("  affidavit of loss ")?.name).toBe("Affidavit of Loss")
		expect(findSharedDocumentType("Contract/Agreement")).toBeNull()
	})

	it("persists Other-mapped names as free text", () => {
		expect(persistedFieldsForSharedDocumentType("Copy Request")).toEqual({
			phDocumentType: "other",
			documentType: "Copy Request",
			documentTypeOther: "Copy Request",
		})
		expect(persistedFieldsForSharedDocumentType("Deed of Donation")).toEqual({
			phDocumentType: "deed",
			documentType: "Deed of Donation",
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
