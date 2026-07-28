import { describe, expect, it } from "vitest"

import {
	BuiltInTemplateIdSchema,
	LegalTemplateFormSchema,
	LegalTemplateUploadAccessSchema,
	TemplateIdSchema,
} from "./legal-templates.schema.js"

const currentWebTemplateIds = [
	"affidavit-of-loss",
	"affidavit-of-discrepancy",
	"sworn-affidavit-name-discrepancy",
	"judicial-affidavit",
	"affidavit-of-undertaking",
	"affidavit-of-undertaking-with-minor",
	"affidavit-of-undertaking-psa-birth-marriage-certificate",
	"omnibus-sworn-statement",
	"copy-certification",
	"verification-and-certification-against-forum-shopping",
	"petition-for-voluntary-confinement-treatment",
	"gsis-board-of-trustees-petition",
	"sworn-statement-assets-liabilities-net-worth",
	"affidavit-of-desistance",
	"deed-of-absolute-sale",
	"special-power-of-attorney",
	"deed-of-donation",
	"contract-of-lease",
	"real-estate-mortgage",
	"contract-of-services",
] as const

describe("TemplateIdSchema", () => {
	it("accepts every current web legal template id", () => {
		for (const templateId of currentWebTemplateIds) {
			expect(TemplateIdSchema.parse(templateId)).toBe(templateId)
			expect(BuiltInTemplateIdSchema.parse(templateId)).toBe(templateId)
		}
	})
})

describe("LegalTemplateFormSchema", () => {
	it("describes built-in fallback forms, ENP upload overrides, and custom forms", () => {
		const forms = [
			{
				id: "built-in-affidavit-of-loss",
				templateId: "affidavit-of-loss",
				source: "default",
				title: "Affidavit of Loss",
				description: "Built-in fallback form",
				fileName: "affidavit-of-loss.pdf",
				contentType: "application/pdf",
				sizeBytes: 12345,
				uploadedByUserId: null,
				createdAt: "2026-07-28T00:00:00.000Z",
				updatedAt: "2026-07-28T00:00:00.000Z",
			},
			{
				id: "enp-upload-affidavit-of-loss",
				templateId: "affidavit-of-loss",
				source: "enp_upload",
				title: "Affidavit of Loss",
				description: "ENP uploaded override form",
				fileObjectId: "file-enp-affidavit-of-loss",
				fileName: "custom-affidavit-of-loss.pdf",
				contentType: "application/pdf",
				sizeBytes: 23456,
				upload: { id: "upload-enp-affidavit-of-loss" },
				uploadedByUserId: "user-enp-1",
				createdAt: "2026-07-28T00:00:00.000Z",
				updatedAt: "2026-07-28T00:00:00.000Z",
			},
			{
				id: "custom-lease-addendum",
				source: "custom",
				title: "Lease Addendum",
				description: null,
				fileObjectId: "file-custom-lease-addendum",
				fileName: "lease-addendum.pdf",
				contentType: "application/pdf",
				sizeBytes: 34567,
				upload: { id: "upload-custom-lease-addendum" },
				uploadedByUserId: "user-enp-1",
				createdAt: "2026-07-28T00:00:00.000Z",
				updatedAt: "2026-07-28T00:00:00.000Z",
			},
		]

		const parsed = forms.map(form => LegalTemplateFormSchema.parse(form))

		expect(parsed.map(form => form.source)).toEqual(["default", "enp_upload", "custom"])
		expect(parsed[0]!.templateId).toBe("affidavit-of-loss")
		expect(parsed[1]!.fileObjectId).toBe("file-enp-affidavit-of-loss")
		expect(parsed[1]!.upload?.id).toBe("upload-enp-affidavit-of-loss")
		expect(parsed[2]!.templateId).toBeUndefined()
		expect(parsed[2]!.upload?.id).toBe("upload-custom-lease-addendum")
	})
})

describe("LegalTemplateUploadAccessSchema", () => {
	it("describes private file access for uploaded forms", () => {
		const parsed = LegalTemplateUploadAccessSchema.parse({
			uploadId: "upload-enp-affidavit-of-loss",
			formId: "enp-upload-affidavit-of-loss",
			fileObjectId: "file-enp-affidavit-of-loss",
			accessUrl: "https://files.example.test/enp-upload-affidavit-of-loss.pdf",
			expiresAt: "2026-07-28T00:10:00.000Z",
		})

		expect(parsed.fileObjectId).toBe("file-enp-affidavit-of-loss")
	})
})
