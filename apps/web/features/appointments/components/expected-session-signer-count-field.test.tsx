import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { ExpectedSessionSignerCountField } from "./expected-session-signer-count-field"

describe("ExpectedSessionSignerCountField", () => {
	it("renders label, helper copy, and default selection", () => {
		render(<ExpectedSessionSignerCountField value={2} onChange={() => {}} />)

		expect(
			screen.getByText("How many people will sign, including you and the notary?")
		).toBeInTheDocument()
		expect(screen.getByRole("combobox")).toHaveTextContent("2 — you and the notary only")
		expect(
			screen.getByText(/Count everyone who will sign the document in this session/)
		).toBeInTheDocument()
	})

	it("reflects updated signer count values", () => {
		const { rerender } = render(
			<ExpectedSessionSignerCountField value={2} onChange={() => {}} audience="enp" />
		)

		rerender(<ExpectedSessionSignerCountField value={6} onChange={() => {}} audience="enp" />)

		expect(screen.getByRole("combobox")).toHaveTextContent("6 signers")
	})

	it("calls onChange when a new option is selected", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()

		render(<ExpectedSessionSignerCountField value={2} onChange={onChange} audience="enp" />)

		await user.click(screen.getByRole("combobox"))
		await user.click(await screen.findByRole("option", { name: "3 signers" }))

		expect(onChange).toHaveBeenCalledWith(3)
	})

	it("keeps an existing value above the usual maximum in the options", () => {
		render(<ExpectedSessionSignerCountField value={999} onChange={() => {}} audience="enp" />)

		expect(screen.getByRole("combobox")).toHaveTextContent("999 signers")
	})
})
