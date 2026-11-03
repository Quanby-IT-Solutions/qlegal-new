import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EdstQuoteAttach } from "./edst-quote-attach"

describe("EdstQuoteAttach", () => {
	it("disables removing stamps below minCount", async () => {
		const user = userEvent.setup()
		const onCountChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				minCount={1}
				amountPhp="30"
				atcCode="DS200"
				onCountChange={onCountChange}
			/>
		)

		const remove = screen.getByRole("button", { name: "Remove eDST stamp" })
		expect(remove).toBeDisabled()
		await user.click(remove)
		expect(onCountChange).not.toHaveBeenCalled()
	})

	it("allows removing stamps down to zero when minCount is 0", async () => {
		const user = userEvent.setup()
		const onCountChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				minCount={0}
				amountPhp="30"
				atcCode="DS200"
				onCountChange={onCountChange}
			/>
		)

		await user.click(screen.getByRole("button", { name: "Remove eDST stamp" }))
		expect(onCountChange).toHaveBeenCalledWith(0)
	})

	it("keeps ATC entry numeric and explains the expected format", async () => {
		const onAtcCodeChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				amountPhp="30"
				atcCode=""
				onAtcCodeChange={onAtcCodeChange}
			/>
		)

		const input = screen.getByLabelText("ATC code")
		expect(screen.getByText("Numbers only, for example 114.")).toBeVisible()
		fireEvent.change(input, { target: { value: "ADC 114" } })
		expect(onAtcCodeChange).toHaveBeenLastCalledWith("114")
	})
})
