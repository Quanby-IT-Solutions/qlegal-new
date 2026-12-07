import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { FieldHelp } from "./field-help"

describe("FieldHelp (the circle i button)", () => {
	it("opens its info on a tap/click and closes on a second tap", async () => {
		const user = userEvent.setup()
		render(<FieldHelp label="About eDST">eDST is non-refundable.</FieldHelp>)

		const button = screen.getByRole("button", { name: "About eDST" })
		expect(button).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByText("eDST is non-refundable.")).not.toBeInTheDocument()

		await user.click(button)
		expect(await screen.findByText("eDST is non-refundable.")).toBeVisible()
		expect(button).toHaveAttribute("aria-expanded", "true")

		await user.click(button)
		expect(button).toHaveAttribute("aria-expanded", "false")
	})

	it("opens from the keyboard", async () => {
		const user = userEvent.setup()
		render(<FieldHelp label="About notarial act">Pick the act.</FieldHelp>)

		await user.tab()
		expect(screen.getByRole("button", { name: "About notarial act" })).toHaveFocus()
		await user.keyboard("{Enter}")
		expect(await screen.findByText("Pick the act.")).toBeVisible()
	})
})
