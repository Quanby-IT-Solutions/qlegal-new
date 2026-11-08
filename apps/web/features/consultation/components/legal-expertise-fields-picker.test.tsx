import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LEGAL_EXPERTISE_FIELDS } from "@repo/contracts"

import { LegalExpertiseFieldsPicker } from "./legal-expertise-fields-picker"

const directory = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: () => directory,
}))

beforeEach(() => {
	directory.data = undefined
	vi.clearAllMocks()
})

describe("choosing the fields of law a consultation is about", () => {
	/**
	 * The list is the lawyers' own. A client picking "Civil & Family Law" is only useful if
	 * some lawyer has said that is what they practise — otherwise the request describes
	 * itself in a vocabulary nobody on the platform answers to.
	 */
	it("offers what lawyers say they practise", () => {
		directory.data = [
			{ id: "l1", legalSpecializations: ["Criminal Law", "Civil & Family Law"] },
			{ id: "l2", legalSpecializations: ["Civil & Family Law", "Maritime Law"] },
			{ id: "l3", legalSpecializations: null },
		]

		render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)

		const offered = screen.getAllByRole("checkbox").map(box => box.getAttribute("aria-label") ?? "")
		// Each field once, alphabetical — including one no preset list has ever contained.
		expect(offered).toEqual(["Civil & Family Law", "Criminal Law", "Maritime Law"])
	})

	it("falls back to the grouped presets before any lawyer has answered", () => {
		render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)

		const offered = screen.getAllByRole("checkbox").map(box => box.getAttribute("aria-label") ?? "")
		// An empty directory must not leave a client staring at a heading and no choices.
		expect(offered).toEqual([...LEGAL_EXPERTISE_FIELDS])
	})

	it("adds and removes a field without disturbing the others", async () => {
		directory.data = [{ id: "l1", legalSpecializations: ["Civil & Family Law", "Criminal Law"] }]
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
	 * The free-text rows outlive any list: a concern nobody has ticked yet is exactly the one
	 * worth hearing about, and a client must never have to misfile their own problem.
	 */
	it("keeps what the client types beside what they ticked", async () => {
		directory.data = [{ id: "l1", legalSpecializations: ["Criminal Law"] }]
		const onChange = vi.fn()
		const user = userEvent.setup()
		render(<LegalExpertiseFieldsPicker value={["Criminal Law"]} onChange={onChange} />)

		await user.type(screen.getByLabelText("Other Area of Practice"), "Maritime")

		expect(onChange).toHaveBeenLastCalledWith(["Criminal Law", "Maritime"])
	})

	it("hides a lawyer-entered test placeholder and Area of education (QUA-376)", () => {
		directory.data = [
			{
				id: "l1",
				legalSpecializations: [
					"test",
					" Test ",
					"TEST",
					"Area of education",
					"Criminal Law",
					"testing",
					"Maritime Law",
				],
			},
		]

		render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)

		const offered = screen.getAllByRole("checkbox").map(box => box.getAttribute("aria-label") ?? "")
		expect(offered).toEqual(["Criminal Law", "Maritime Law", "testing"])
		expect(screen.getByLabelText("Other Practice Areas")).toBeInTheDocument()
		expect(screen.getByLabelText("Other Area of Practice")).toBeInTheDocument()
	})

	it("falls back to the presets when every lawyer field is retired", () => {
		directory.data = [{ id: "l1", legalSpecializations: ["test", " Test ", "Area of education"] }]

		render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)

		const offered = screen.getAllByRole("checkbox").map(box => box.getAttribute("aria-label") ?? "")
		expect(offered).toEqual([...LEGAL_EXPERTISE_FIELDS])
	})

	it("does not submit a retired literal typed into either Other row", async () => {
		directory.data = [{ id: "l1", legalSpecializations: ["Criminal Law"] }]
		const onChange = vi.fn()
		const user = userEvent.setup()
		render(<LegalExpertiseFieldsPicker value={["Criminal Law"]} onChange={onChange} />)

		await user.type(screen.getByLabelText("Other Area of Practice"), "test")
		expect(onChange).toHaveBeenLastCalledWith(["Criminal Law"])

		await user.clear(screen.getByLabelText("Other Area of Practice"))
		await user.type(screen.getByLabelText("Other Practice Areas"), "testing")
		expect(onChange).toHaveBeenLastCalledWith(["Criminal Law", "testing"])
	})
})
