import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { QuoteSignerCountNote } from "./quote-signer-count-note"

const party = (partyIndex: number, extra: Record<string, unknown> = {}) => ({
	partyIndex,
	name: `Signer ${partyIndex + 1}`,
	role: "client" as const,
	signedAt: null,
	signedLocation: null,
	...extra,
})

describe("QuoteSignerCountNote", () => {
	it("shows the change when the ENP quoted a different number of signers", () => {
		render(
			<QuoteSignerCountNote
				details={{
					mode: "live",
					partyStructure: "multiple",
					clientPartyCount: 1,
					parties: [party(0), party(1), party(2)],
				}}
			/>
		)
		expect(screen.getByRole("note")).toHaveTextContent(
			"Signers changed by your notary: you entered 1 signer, the quote has 3."
		)
	})

	it("renders nothing when the count is unchanged or was never recorded", () => {
		const { container, rerender } = render(
			<QuoteSignerCountNote
				details={{
					mode: "live",
					partyStructure: "multiple",
					clientPartyCount: 2,
					parties: [party(0), party(1)],
				}}
			/>
		)
		expect(container).toBeEmptyDOMElement()
		rerender(
			<QuoteSignerCountNote
				details={{ mode: "live", partyStructure: "individual", parties: [party(0)] }}
			/>
		)
		expect(container).toBeEmptyDOMElement()
	})
})
