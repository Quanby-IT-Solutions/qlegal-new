import { hybridQuoteSignerError } from "./hybrid-quote-signers"

describe("hybridQuoteSignerError", () => {
	it("rejects a hybrid notarization quote with only the notary and client", () => {
		expect(
			hybridQuoteSignerError({ sessionMode: "hybrid", isConsultation: false, signerCount: 2 })
		).toContain("at least 3 signers")
	})

	it("accepts a hybrid quote with three or more signers", () => {
		expect(
			hybridQuoteSignerError({ sessionMode: "hybrid", isConsultation: false, signerCount: 3 })
		).toBeNull()
		expect(
			hybridQuoteSignerError({ sessionMode: "hybrid", isConsultation: false, signerCount: 5 })
		).toBeNull()
	})

	it("does not restrict remote, in-person or consultation quotes", () => {
		expect(
			hybridQuoteSignerError({ sessionMode: "remote", isConsultation: false, signerCount: 2 })
		).toBeNull()
		expect(
			hybridQuoteSignerError({ sessionMode: "in_person", isConsultation: false, signerCount: 2 })
		).toBeNull()
		expect(
			hybridQuoteSignerError({ sessionMode: "hybrid", isConsultation: true, signerCount: 2 })
		).toBeNull()
	})
})
