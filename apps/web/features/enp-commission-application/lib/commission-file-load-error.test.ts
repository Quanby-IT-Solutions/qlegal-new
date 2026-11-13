import { commissionFileLoadErrorMessage } from "./commission-file-load-error"

describe("commissionFileLoadErrorMessage", () => {
	it("maps storage not-found responses to an actionable re-upload hint", () => {
		expect(commissionFileLoadErrorMessage("File object not found in storage", 404)).toBe(
			"Certificate file is missing from storage. Ask the ENP to re-upload it from Profile."
		)
		expect(commissionFileLoadErrorMessage("Object storage read failed (NoSuchKey)", 502)).toBe(
			"Certificate file is missing from storage. Ask the ENP to re-upload it from Profile."
		)
		expect(commissionFileLoadErrorMessage("anything", 404)).toBe(
			"Certificate file is missing from storage. Ask the ENP to re-upload it from Profile."
		)
	})

	it("passes through unrelated errors", () => {
		expect(commissionFileLoadErrorMessage("Sub-organization access denied", 403)).toBe(
			"Sub-organization access denied"
		)
	})
})
