import { emailFromQlegalOnlyMemberId, qlegalOnlyMemberId } from "./qlegal-only-member"

describe("qlegal-only member ids", () => {
	it("round-trips a leftover ENP email", () => {
		expect(qlegalOnlyMemberId("Vega.clarence.09@gmail.com")).toBe(
			"qlegal:vega.clarence.09@gmail.com"
		)
		expect(emailFromQlegalOnlyMemberId("qlegal:vega.clarence.09@gmail.com")).toBe(
			"vega.clarence.09@gmail.com"
		)
	})

	it("ignores DocOnChain member ids", () => {
		expect(emailFromQlegalOnlyMemberId("36")).toBeNull()
	})
})
