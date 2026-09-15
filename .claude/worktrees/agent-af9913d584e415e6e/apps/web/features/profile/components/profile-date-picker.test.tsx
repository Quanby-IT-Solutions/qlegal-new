import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ProfileDatePicker } from "./profile-date-picker"

describe("ProfileDatePicker", () => {
	it("renders a profile date value in a readable format", () => {
		render(<ProfileDatePicker id="nc-roll-date" value="2026-01-15" onChange={vi.fn()} />)

		expect(screen.getByRole("button", { name: /Jan 15, 2026/ })).toBeInTheDocument()
	})

	it("renders placeholder text when no date is set", () => {
		render(<ProfileDatePicker id="nc-roll-date" value="" onChange={vi.fn()} />)

		expect(screen.getByRole("button", { name: /Select date/ })).toBeInTheDocument()
	})
})
