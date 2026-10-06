import { summarizeBillerooErrorBody } from "./billeroo-errors"

describe("summarizeBillerooErrorBody", () => {
	it("prefers message string", () => {
		expect(
			summarizeBillerooErrorBody(
				JSON.stringify({ status: 422, message: "Company code ABCDE is invalid" })
			)
		).toBe("Company code ABCDE is invalid")
	})

	it("flattens messages object", () => {
		expect(
			summarizeBillerooErrorBody(
				JSON.stringify({
					messages: { companyCode: ["Company code does not exist"] },
				})
			)
		).toBe("companyCode: Company code does not exist")
	})
})
