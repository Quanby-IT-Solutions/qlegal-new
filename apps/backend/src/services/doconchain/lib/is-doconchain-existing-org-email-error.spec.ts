import {
	DoconchainEmailInForeignOrganizationError,
	isDoconchainExistingOrganizationEmailError,
} from "./is-doconchain-existing-org-email-error"

describe("isDoconchainExistingOrganizationEmailError", () => {
	it("matches the classic another-organization message", () => {
		expect(
			isDoconchainExistingOrganizationEmailError(
				'DC add sub-org member failed (400): {"message":"You cannot add an email that already exist in another organization."}'
			)
		).toBe(true)
	})

	it("matches the your-or-another-organization message", () => {
		expect(
			isDoconchainExistingOrganizationEmailError(
				'DC auto-join 400: {"message":"You cannot add an email that already exist in your or another organization."}'
			)
		).toBe(true)
	})

	it("does not match a normal already-a-member conflict", () => {
		expect(
			isDoconchainExistingOrganizationEmailError(
				'DC auto-join 409: {"message":"User is already a member of this organization."}'
			)
		).toBe(false)
	})

	it("matches the user-facing foreign-organization error", () => {
		const err = new DoconchainEmailInForeignOrganizationError("testenp111@yopmail.com")
		expect(isDoconchainExistingOrganizationEmailError(err)).toBe(true)
		expect(err.message).toContain("testenp111@yopmail.com")
		expect(err.message).toContain("outside Quanby Legal")
	})
})
