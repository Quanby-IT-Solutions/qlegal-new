import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
	emptyQuoteAvailabilitySlotValues,
	QuoteAvailabilitySlotsFields,
} from "./quote-availability-slots-fields"

beforeAll(() => {
	if (!Element.prototype.getAnimations) {
		Element.prototype.getAnimations = vi.fn(() => [])
	}
})

afterEach(() => {
	vi.useRealTimers()
})

describe("QuoteAvailabilitySlotsFields", () => {
	it("uses five slot buttons that open a calendar time picker", async () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-09-04T08:00:00"))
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
		expect(screen.getByRole("button", { name: "Slot 1" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Slot 5" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "09:00" })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Slot 1" }))

		expect(screen.getByRole("dialog", { name: "Select slot 1" })).toBeVisible()
		fireEvent.click(screen.getByRole("button", { name: "09:00" }))

		expect(screen.queryByRole("dialog", { name: "Select slot 1" })).not.toBeInTheDocument()
		expect(screen.getByText("1 of 5 selected")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Slot 1" })).not.toBeInTheDocument()
		expect(screen.queryByText(/^Slot 1:/)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Sep .*9:00 AM/ })).toHaveClass("bg-primary/10")

		const latestValues = onChange.mock.calls.at(-1)?.[0] as string[]
		expect(latestValues).toHaveLength(5)
		expect(latestValues[0]).toContain("T09:00")
	})

	it("closes the slot calendar when the user clicks outside the dialog", async () => {
		render(
			<QuoteAvailabilitySlotsFields
				values={emptyQuoteAvailabilitySlotValues()}
				onChange={vi.fn()}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "Slot 1" }))

		expect(screen.getByRole("dialog", { name: "Select slot 1" })).toBeVisible()
		await userEvent.click(document.querySelector("[data-slot='dialog-overlay']")!)

		await waitFor(() => {
			expect(screen.queryByRole("dialog", { name: "Select slot 1" })).not.toBeInTheDocument()
		})
	})

	it("disables past times when selecting a slot for today", async () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-09-04T14:20:00"))

		render(
			<QuoteAvailabilitySlotsFields
				values={emptyQuoteAvailabilitySlotValues()}
				onChange={vi.fn()}
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Slot 1" }))

		expect(screen.getByRole("button", { name: "14:00" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "14:30" })).toBeEnabled()
	})

	it("allows same-day evening slots that are still in the future", async () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date("2026-09-04T17:36:00"))

		render(
			<QuoteAvailabilitySlotsFields
				values={emptyQuoteAvailabilitySlotValues()}
				onChange={vi.fn()}
			/>
		)

		fireEvent.click(screen.getByRole("button", { name: "Slot 1" }))

		expect(screen.getByRole("button", { name: "17:30" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "18:00" })).toBeEnabled()
	})
})
