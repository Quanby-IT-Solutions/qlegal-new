import {
	ENTERPRISE_FORM_FIELD_KEYS,
	EnterpriseFormFieldValidationError,
	LOCKED_CUSTOMER_FIELD_KEYS,
	normalizePreparedValues,
	validateEditableFieldKeys,
} from "./enterprise-form-fields"

describe("enterprise prepared form field registry", () => {
	it("always locks the authorized signatory name", () => {
		expect(LOCKED_CUSTOMER_FIELD_KEYS).toContain("signatoryFullName")
		expect(() => validateEditableFieldKeys(["signatoryFullName"])).toThrow(
			EnterpriseFormFieldValidationError
		)
	})

	it("rejects unknown field keys for values and editability", () => {
		expect(() => normalizePreparedValues({ untrustedField: "value" })).toThrow(
			EnterpriseFormFieldValidationError
		)
		expect(() => validateEditableFieldKeys(["untrustedField"])).toThrow(
			EnterpriseFormFieldValidationError
		)
	})

	it("uses a deterministic, conservative editable-field default", () => {
		expect(validateEditableFieldKeys()).toEqual([])
		expect(validateEditableFieldKeys(["adminEmail", "registeredCorporateName"])).toEqual([
			"registeredCorporateName",
			"adminEmail",
		])
		expect(ENTERPRISE_FORM_FIELD_KEYS).toContain("signatoryFullName")
	})
})
