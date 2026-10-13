import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { LEGAL_EXPERTISE_FIELDS } from "@repo/contracts"

import { LegalExpertiseFieldsPicker } from "./legal-expertise-fields-picker"

describe("choosing the fields of law a consultation is about", () => {
	it("offers the ten grouped fields", () => {
		render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)

		for (const field of LEGAL_EXPERTISE_FIELDS) {
			expect(screen.getByRole("checkbox", { name: field })).toBeInTheDocument()
		}
	})

	it("adds and removes a field without disturbing the others", async () => {
		const onChange = vi.fn()
		const user = userEvent.setup()
		const { rerender } = render(<LegalExpertiseFieldsPicker value={[]} onChange={onChange} />)

		await user.click(screen.getByRole("checkbox", { name: "Criminal Law" }))
		expect(onChange).toHaveBeenLastCalledWith(["Criminal Law"])

		rerender(
			<LegalExpertiseFieldsPicker
				value={["Civil & Family Law", "Criminal Law"]}
				onChange={onChange}
			/>
		)
		await user.click(screen.getByRole("checkbox", { name: "Criminal Law" }))
		expect(onChange).toHaveBeenLastCalledWith(["Civil & Family Law"])
	})

	/**
	 * The reason the two free-text rows exist: a client whose problem is not on the list must
	 * not have to misfile it to get past the screen. What they type travels as an ordinary
	 * entry, the way a lawyer's own out-of-list specializations always have.
	 */
	it("keeps what the client types beside what they ticked", async () => {
		const onChange = vi.fn()
		const user = userEvent.setup()
		render(<LegalExpertiseFieldsPicker value={["Criminal Law"]} onChange={onChange} />)

		await user.type(screen.getByLabelText("Other Legal Expertise"), "Maritime")

		expect(onChange).toHaveBeenLastCalledWith(["Criminal Law", "Maritime"])
	})
})
