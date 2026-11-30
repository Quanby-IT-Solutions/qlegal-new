import {
	assertNotarialActForNewWork,
	isRetiredNotarialRequestType,
	NOTARIAL_REQUEST_FROM_NOTARIZED_MESSAGE,
} from "./retired-notarial-requests"

describe("retired notarial requests (RON-143)", () => {
	it("flags only inspection and reproduction", () => {
		expect(isRetiredNotarialRequestType("inspection_request")).toBe(true)
		expect(isRetiredNotarialRequestType("reproduction_request")).toBe(true)
		for (const type of ["acknowledgment", "jurat", "oath_affirmation", "signature_witnessing", null]) {
			expect(isRetiredNotarialRequestType(type)).toBe(false)
		}
	})

	it("refuses new work typed as one, pointing to Notarized", () => {
		expect(() => assertNotarialActForNewWork(["acknowledgment", "inspection_request"])).toThrow(
			NOTARIAL_REQUEST_FROM_NOTARIZED_MESSAGE
		)
		expect(() => assertNotarialActForNewWork(["reproduction_request"])).toThrow(/Notarized/)
		expect(() => assertNotarialActForNewWork(["jurat", undefined, null])).not.toThrow()
	})

	it("lets an existing record of that type finish on its old flow", () => {
		expect(() =>
			assertNotarialActForNewWork(["inspection_request"], ["inspection_request"])
		).not.toThrow()
		expect(() =>
			assertNotarialActForNewWork(["reproduction_request"], ["inspection_request"])
		).toThrow()
	})
})
