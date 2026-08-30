import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ExpectedSessionSignerCountField } from "./expected-session-signer-count-field"

describe("ExpectedSessionSignerCountField", () => {
	it("renders label and helper copy", () => {
		render(<ExpectedSessionSignerCountField value={2} onChange={() => {}} />)

		expect(
			screen.getByLabelText("How many people will sign, including you and the notary?")
		).toHaveValue(2)
		expect(
			screen.getByText(/Count everyone who will sign the document in this session/)
		).toBeInTheDocument()
	})

	it("reflects updated signer count values", () => {
		const { rerender } = render(
			<ExpectedSessionSignerCountField value={2} onChange={() => {}} />
		)

		rerender(<ExpectedSessionSignerCountField value={6} onChange={() => {}} />)

		expect(
			screen.getByLabelText("How many people will sign, including you and the notary?")
		).toHaveValue(6)
	})
})
