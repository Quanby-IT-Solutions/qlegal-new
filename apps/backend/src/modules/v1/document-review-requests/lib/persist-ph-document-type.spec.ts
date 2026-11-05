import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"

import {
	persistedPhDocumentTypeFields,
	persistedPhDocumentTypeForUploadFile,
} from "./persist-ph-document-type"

const migrationSql = readFileSync(
	join(
		__dirname,
		"../../../../../../../packages/db/src/migrations/20261031140000_ph_notarial_document_type/migration.sql"
	),
	"utf8"
)

function badRequestMessage(run: () => void): string {
	try {
		run()
	} catch (error) {
		if (error instanceof ORPCError) {
			expect(error.code).toBe("BAD_REQUEST")
			return error.message
		}
		throw error
	}
	throw new Error("expected BAD_REQUEST")
}

describe("persisted PH document type", () => {
	it("stores the category label and leaves the free-text name empty", () => {
		expect(
			persistedPhDocumentTypeFields({
				phDocumentType: "power_of_attorney",
				documentType: "ignored custom title",
			})
		).toEqual({
			phDocumentType: "power_of_attorney",
			documentTypeOther: null,
			documentType: "Special/General Power of Attorney",
		})
	})

	it("stores Other's trimmed name on both document_type and document_type_other", () => {
		expect(
			persistedPhDocumentTypeForUploadFile(
				{ phDocumentType: "other", documentTypeOther: "  Deed of Assignment  " },
				{}
			)
		).toEqual({
			phDocumentType: "other",
			documentTypeOther: "Deed of Assignment",
			documentType: "Deed of Assignment",
		})
	})

	it("returns BAD_REQUEST for an invalid type", () => {
		expect(
			badRequestMessage(() => persistedPhDocumentTypeFields({ phDocumentType: "notarized_poem" }))
		).toBe("Invalid document type.")
	})

	it("returns BAD_REQUEST when Other is empty or a listed type includes a name", () => {
		expect(
			badRequestMessage(() =>
				persistedPhDocumentTypeFields({ phDocumentType: "other", documentTypeOther: "  " })
			)
		).toBe("Enter the name of your document type.")
		expect(
			badRequestMessage(() =>
				persistedPhDocumentTypeFields({
					phDocumentType: "affidavit",
					documentTypeOther: "Affidavit of Loss",
				})
			)
		).toBe("Document type name is only allowed when the type is Other.")
	})

	it("keeps a legacy free-text name when no category is sent", () => {
		expect(persistedPhDocumentTypeFields({ documentType: " Affidavit of Loss " })).toEqual({
			phDocumentType: null,
			documentTypeOther: null,
			documentType: "Affidavit of Loss",
		})
	})
})

describe("ph notarial document type migration", () => {
	it("adds a nullable enum and document_type_other without rewriting existing document_type values", () => {
		expect(migrationSql).toContain('CREATE TYPE "ph_notarial_document_type" AS ENUM')
		for (const value of [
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
		]) {
			expect(migrationSql).toContain(`'${value}'`)
		}
		expect(migrationSql).toContain(
			'ADD COLUMN IF NOT EXISTS "ph_document_type" "ph_notarial_document_type"'
		)
		expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS "document_type_other" text')
		expect(migrationSql).toContain('"ph_document_type" IS NULL')
		expect(migrationSql).toContain('char_length("document_type_other") BETWEEN 1 AND 120')
		expect(migrationSql).not.toMatch(/UPDATE\s+"document_review_request_files"/i)
		expect(migrationSql).not.toMatch(/ALTER\s+COLUMN\s+"document_type"/i)
	})
})

describe("persistedPhDocumentTypeFields shared catalog (QUA-304)", () => {
	it("keeps a shared catalog name that matches the category", () => {
		expect(
			persistedPhDocumentTypeFields({
				phDocumentType: "affidavit",
				documentType: "Affidavit of Loss",
			})
		).toEqual({
			phDocumentType: "affidavit",
			documentTypeOther: null,
			documentType: "Affidavit of Loss",
		})
	})

	it("falls back to the category label for a mismatched name", () => {
		expect(
			persistedPhDocumentTypeFields({ phDocumentType: "deed", documentType: "Affidavit of Loss" })
				.documentType
		).toBe("Deed (Sale, Donation, Assignment, Extrajudicial Settlement)")
	})
})
