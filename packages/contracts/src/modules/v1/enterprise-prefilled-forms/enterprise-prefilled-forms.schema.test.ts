import { describe, expect, it } from "vitest"

import {
	CreateConversationPreparedEnterpriseFormSchema,
	CreatePreparedEnterpriseFormSchema,
	CreateStandalonePreparedEnterpriseFormSchema,
	EnterprisePreparedEditableFieldKeysSchema,
	EnterprisePreparedFieldKeySchema,
	PublicPreparedEnterpriseDocumentUploadResultSchema,
	PublicPreparedEnterpriseDocumentUploadSchema,
	PublicPreparedEnterpriseFormResolveSchema,
	PublicPreparedEnterpriseFormSubmitSchema,
	PublicPreparedEnterpriseTokenSchema,
} from "./enterprise-prefilled-forms.schema.js"

describe("EnterprisePreparedFieldKeySchema", () => {
	it("rejects keys outside the prepared enterprise field registry", () => {
		expect(EnterprisePreparedFieldKeySchema.safeParse("unknownField").success).toBe(false)
	})
})

describe("EnterprisePreparedEditableFieldKeysSchema", () => {
	it("rejects the permanently locked signatory full name", () => {
		expect(EnterprisePreparedEditableFieldKeysSchema.safeParse(["signatoryFullName"]).success).toBe(
			false
		)
	})
})

describe("CreatePreparedEnterpriseFormSchema", () => {
	it("requires a sales lead id", () => {
		expect(
			CreatePreparedEnterpriseFormSchema.safeParse({
				values: { registeredCorporateName: "Acme, Inc." },
			}).success
		).toBe(false)
	})

	it("enforces existing enterprise field maximum lengths", () => {
		expect(
			CreatePreparedEnterpriseFormSchema.safeParse({
				salesLeadId: 1,
				values: { registeredCorporateName: "a".repeat(256) },
			}).success
		).toBe(false)
	})
})

describe("CreateConversationPreparedEnterpriseFormSchema", () => {
	it("requires a QChat conversation id", () => {
		expect(
			CreateConversationPreparedEnterpriseFormSchema.safeParse({
				values: { registeredCorporateName: "Acme, Inc." },
			}).success
		).toBe(false)
	})

	it("accepts a QChat conversation id", () => {
		expect(
			CreateConversationPreparedEnterpriseFormSchema.safeParse({
				conversationId: "conversation-1",
				values: { registeredCorporateName: "Acme, Inc." },
			}).success
		).toBe(true)
	})
})

describe("CreateStandalonePreparedEnterpriseFormSchema", () => {
	it("allows sales to start a prepared form without a lead or QChat conversation", () => {
		const result = CreateStandalonePreparedEnterpriseFormSchema.safeParse({
			values: { registeredCorporateName: "Acme, Inc." },
		})

		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.values).toEqual(
				expect.objectContaining({ registeredCorporateName: "Acme, Inc." })
			)
			expect(result.data.editableFieldKeys).toEqual([])
		}
	})
})

describe("PublicPreparedEnterpriseTokenSchema", () => {
	it("enforces opaque token length bounds", () => {
		expect(PublicPreparedEnterpriseTokenSchema.safeParse("short").success).toBe(false)
		expect(PublicPreparedEnterpriseTokenSchema.safeParse("a".repeat(201)).success).toBe(false)
	})
})

describe("PublicPreparedEnterpriseFormSubmitSchema", () => {
	it("requires the customer's signature and active terms acceptance", () => {
		expect(
			PublicPreparedEnterpriseFormSubmitSchema.safeParse({
				token: "a".repeat(32),
				formValues: { acceptedTerms: true },
			}).success
		).toBe(false)

		expect(
			PublicPreparedEnterpriseFormSubmitSchema.safeParse({
				token: "a".repeat(32),
				formValues: {
					signatureDataUrl: `data:image/png;base64,${"a".repeat(40)}`,
					acceptedTerms: false,
				},
			}).success
		).toBe(false)
	})

	it("rejects a caller-supplied replacement signatory name", () => {
		expect(
			PublicPreparedEnterpriseFormSubmitSchema.safeParse({
				token: "a".repeat(32),
				formValues: {
					signatoryFullName: "Changed Name",
					signatureDataUrl: `data:image/png;base64,${"a".repeat(40)}`,
					acceptedTerms: true,
				},
			}).success
		).toBe(false)
	})

	it("accepts customer-editable values with signature and terms", () => {
		expect(
			PublicPreparedEnterpriseFormSubmitSchema.safeParse({
				token: "a".repeat(32),
				formValues: {
					signatoryCorporateTitle: "Chief Executive Officer",
					signatureDataUrl: `data:image/png;base64,${"a".repeat(40)}`,
					acceptedTerms: true,
				},
			}).success
		).toBe(true)
	})
})

describe("PublicPreparedEnterpriseFormResolveSchema", () => {
	it("rejects internal prepared form identifiers in the anonymous response", () => {
		expect(
			PublicPreparedEnterpriseFormResolveSchema.safeParse({
				preparedFormId: "internal-form-id",
				status: "active",
				values: { signatoryFullName: "Ada Signatory" },
				editableFieldKeys: [],
				documents: [],
			}).success
		).toBe(false)
	})
})

describe("PublicPreparedEnterpriseDocumentUploadSchema", () => {
	const validUpload = {
		token: "a".repeat(32),
		documentType: "sec_dti_certificate",
		fileName: "certificate.pdf",
		mimeType: "application/pdf",
		sizeBytes: 1024,
		fileBase64: "JVBERi0xLjQ=",
	}

	it("accepts a token-bound upload for a required document type", () => {
		expect(PublicPreparedEnterpriseDocumentUploadSchema.safeParse(validUpload).success).toBe(true)
	})

	it("rejects unsupported document types", () => {
		expect(
			PublicPreparedEnterpriseDocumentUploadSchema.safeParse({
				...validUpload,
				documentType: "unrelated_document",
			}).success
		).toBe(false)
	})

	it("rejects caller-supplied internal identifiers", () => {
		for (const unsafeIdentifier of [
			"preparedFormId",
			"stagingId",
			"tokenHash",
			"createdByUserId",
			"salesLeadId",
		]) {
			expect(
				PublicPreparedEnterpriseDocumentUploadSchema.safeParse({
					...validUpload,
					[unsafeIdentifier]: "internal-id",
				}).success
			).toBe(false)
		}
	})

	it("returns only safe document metadata", () => {
		expect(
			PublicPreparedEnterpriseDocumentUploadResultSchema.safeParse({
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: 1024,
				contentBase64: "JVBERi0xLjQ=",
			}).success
		).toBe(false)
	})
})
