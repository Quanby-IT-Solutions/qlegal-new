import { describe, expect, it } from "vitest"

import {
	CreatePreparedEnterpriseFormSchema,
	EnterprisePreparedEditableFieldKeysSchema,
	EnterprisePreparedFieldKeySchema,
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
})
