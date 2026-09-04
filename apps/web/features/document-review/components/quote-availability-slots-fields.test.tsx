import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, describe, expect, it, vi } from "vitest"

import {
	emptyQuoteAvailabilitySlotValues,
	QuoteAvailabilitySlotsFields,
} from "./quote-availability-slots-fields"

beforeAll(() => {
	if (!Element.prototype.getAnimations) {
		Element.prototype.getAnimations = vi.fn(() => [])
	}
})

describe("QuoteAvailabilitySlotsFields", () => {
	it("uses a calendar time-slot picker for the five ENP availability slots", async () => {
		const onChange = vi.fn()

		function ControlledSlots() {
			const [values, setValues] = React.useState(emptyQuoteAvailabilitySlotValues())
			return (
				<QuoteAvailabilitySlotsFields
					values={values}
					onChange={next => {
						setValues(next)
						onChange(next)
					}}
				/>
			)
		}

		render(<ControlledSlots />)

		expect(screen.queryByLabelText("Time 1")).not.toBeInTheDocument()
		expect(screen.getByText("0 of 5 selected")).toBeVisible()

		await userEvent.click(screen.getByRole("button", { name: "09:00" }))
		await userEvent.click(screen.getByRole("button", { name: "09:30" }))
		await userEvent.click(screen.getByRole("button", { name: "10:00" }))
		await userEvent.click(screen.getByRole("button", { name: "10:30" }))
		await userEvent.click(screen.getByRole("button", { name: "11:00" }))

		expect(screen.getByText("5 of 5 selected")).toBeVisible()
		const latestValues = onChange.mock.calls.at(-1)?.[0] as string[]
		expect(latestValues).toHaveLength(5)
		expect(latestValues.every(Boolean)).toBe(true)
	})
})
