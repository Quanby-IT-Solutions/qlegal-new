import { describe, expect, it } from "vitest"

import { BOUNDED_JSON_RECORD_MAX_KEYS } from "../shared/schemas.js"
import {
	allowedDefaultTemplateIds,
	BASIC_DEFAULT_TEMPLATE_IDS,
	BASIC_DEFAULT_TEMPLATE_LIMIT,
	BuiltInTemplateIdSchema,
	defaultTemplateLimit,
	FIRM_DEFAULT_TEMPLATE_IDS,
	FIRM_DEFAULT_TEMPLATE_LIMIT,
	LegalTemplateFieldSchema,
	LegalTemplateFieldsUpsertRequestSchema,
	LegalTemplateFieldUpsertSchema,
	LegalTemplateFormDraftSchema,
	LegalTemplateFormSchema,
	LegalTemplateRenderRequestSchema,
	LegalTemplateUploadAccessSchema,
	LegalTemplateUpsertFormDraftSchema,
	LegalTemplateValidateUploadResponseSchema,
	TemplateIdSchema,
	UpsertDraftInputSchema,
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
	"copy-request-verification",
	"verification-and-certification-against-forum-shopping",
	"petition-for-voluntary-confinement-treatment",
	"gsis-board-of-trustees-petition",
	"sworn-statement-assets-liabilities-net-worth",
	"affidavit-of-desistance",
	"deed-of-absolute-sale",
	"deed-of-absolute-sale-land",
	"deed-of-absolute-sale-motor-vehicle",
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

describe("default template entitlements", () => {
	it("exposes Affidavit of Loss, land/MV deeds, and Copy Request as default template ids", () => {
		expect(BASIC_DEFAULT_TEMPLATE_IDS).toHaveLength(BASIC_DEFAULT_TEMPLATE_LIMIT)
		expect(FIRM_DEFAULT_TEMPLATE_IDS).toHaveLength(FIRM_DEFAULT_TEMPLATE_LIMIT)
		expect(BASIC_DEFAULT_TEMPLATE_LIMIT).toBe(4)
		expect(FIRM_DEFAULT_TEMPLATE_LIMIT).toBe(4)
		expect(defaultTemplateLimit(false)).toBe(4)
		expect(defaultTemplateLimit(true)).toBe(4)
		expect(allowedDefaultTemplateIds(false)).toEqual([...BASIC_DEFAULT_TEMPLATE_IDS])
		expect(allowedDefaultTemplateIds(true)).toEqual([...FIRM_DEFAULT_TEMPLATE_IDS])
		expect(BASIC_DEFAULT_TEMPLATE_IDS.every(id => FIRM_DEFAULT_TEMPLATE_IDS.includes(id))).toBe(
			true
		)
		expect(BASIC_DEFAULT_TEMPLATE_IDS).toContain("affidavit-of-loss")
		expect(BASIC_DEFAULT_TEMPLATE_IDS).toContain("copy-request-verification")
		expect(BASIC_DEFAULT_TEMPLATE_IDS).not.toContain("deed-of-absolute-sale")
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
				upload: {
					id: "upload-enp-affidavit-of-loss",
					templateFormat: "pdf",
					validationStatus: "pending",
					detectedPlaceholderKeys: [],
				},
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
				upload: {
					id: "upload-custom-lease-addendum",
					templateFormat: "pdf",
					validationStatus: "pending",
					detectedPlaceholderKeys: [],
				},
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

describe("legal template placeholder schemas", () => {
	it("accepts configured legal template fields", () => {
		const result = LegalTemplateFieldSchema.parse({
			id: "550e8400-e29b-41d4-a716-446655440000",
			formId: "550e8400-e29b-41d4-a716-446655440001",
			key: "client_name",
			label: "Client name",
			type: "text",
			required: true,
			options: [],
			defaultValue: null,
			helpText: null,
			inputMode: null,
			sortOrder: 0,
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
		})

		expect(result.key).toBe("client_name")
	})

	it("rejects unsafe placeholder keys", () => {
		expect(() =>
			LegalTemplateFieldUpsertSchema.parse({
				key: "../client",
				label: "Client",
				type: "text",
				required: false,
				options: [],
				defaultValue: null,
				helpText: null,
				sortOrder: 0,
			})
		).toThrow()
	})

	it("limits configured field definitions to the supported placeholder count", () => {
		expect(() =>
			LegalTemplateFieldsUpsertRequestSchema.parse({
				formId: "550e8400-e29b-41d4-a716-446655440001",
				fields: Array.from({ length: 201 }, (_, sortOrder) => ({
					key: `field_${sortOrder}`,
					label: `Field ${sortOrder}`,
					type: "text",
					required: false,
					options: [],
					defaultValue: null,
					helpText: null,
					sortOrder,
				})),
			})
		).toThrow()
	})

	it("accepts docx and pdf export formats", () => {
		expect(
			LegalTemplateRenderRequestSchema.parse({
				formId: "550e8400-e29b-41d4-a716-446655440001",
				format: "pdf",
				values: { client_name: "Ada" },
			}).format
		).toBe("pdf")
	})

	it("accepts DOCX validation results with fillable placeholders", () => {
		const result = LegalTemplateValidateUploadResponseSchema.parse({
			uploadId: "550e8400-e29b-41d4-a716-446655440002",
			templateFormat: "docx",
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name"],
			errors: [],
		})

		expect(result.templateFormat).toBe("docx")
	})

	it("rejects PDF validation results with fillable placeholders", () => {
		expect(() =>
			LegalTemplateValidateUploadResponseSchema.parse({
				uploadId: "550e8400-e29b-41d4-a716-446655440002",
				templateFormat: "pdf",
				validationStatus: "valid",
				detectedPlaceholderKeys: ["client_name"],
				errors: [],
			})
		).toThrow()
	})

	it("accepts custom legal form draft data", () => {
		const result = LegalTemplateFormDraftSchema.parse({
			formId: "550e8400-e29b-41d4-a716-446655440001",
			draftData: { client_name: "Ada", agreed: true },
			updatedAt: null,
		})

		expect(result.draftData).toEqual({ client_name: "Ada", agreed: true })
	})

	it("rejects render values over the bounded record key-count cap", () => {
		expect(() =>
			LegalTemplateRenderRequestSchema.parse({
				formId: "550e8400-e29b-41d4-a716-446655440001",
				format: "pdf",
				values: Object.fromEntries(
					Array.from({ length: BOUNDED_JSON_RECORD_MAX_KEYS + 1 }, (_, index) => [
						`field_${index}`,
						"value",
					])
				),
			})
		).toThrow()
	})

	it("rejects unsupported draft value types", () => {
		expect(() =>
			LegalTemplateUpsertFormDraftSchema.parse({
				formId: "550e8400-e29b-41d4-a716-446655440001",
				draftData: { signedAt: new Date() },
			})
		).toThrow()
		expect(() =>
			UpsertDraftInputSchema.parse({
				templateId: "affidavit-of-loss",
				data: { signedAt: new Date() },
			})
		).toThrow()
	})
})
