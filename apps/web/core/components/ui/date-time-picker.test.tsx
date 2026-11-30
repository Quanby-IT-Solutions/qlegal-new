import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DateTimePicker } from "./date-time-picker"

describe("DateTimePicker", () => {
	it("stacks date and time on narrow screens and keeps labels on one line", () => {
		const onChange = vi.fn()
		render(
			<DateTimePicker
				id="paid-at"
				date="2026-11-11"
				time="10:00"
				onChange={onChange}
				dateLabel="BIR payment date"
				timeLabel="Payment time (PHT)"
			/>
		)

		const dateLabel = screen.getByText("BIR payment date")
		const timeLabel = screen.getByText("Payment time (PHT)")
		expect(dateLabel).toBeVisible()
		expect(timeLabel).toBeVisible()
		expect(dateLabel).toHaveClass("whitespace-nowrap")
		expect(timeLabel).toHaveClass("whitespace-nowrap")

		const root = dateLabel.parentElement?.parentElement
		expect(root).toHaveClass("grid", "min-w-0", "grid-cols-1", "gap-3", "sm:grid-cols-2")
		expect(dateLabel.parentElement).toHaveClass("min-w-0")
		expect(dateLabel.parentElement?.className).not.toMatch(/flex-1/)
		expect(timeLabel.parentElement).toHaveClass("min-w-0")
		expect(timeLabel.parentElement?.className).not.toMatch(/shrink-0/)

		const dateButton = screen.getByRole("button", { name: "BIR payment date" })
		expect(dateButton).toHaveClass("w-full", "min-w-0")
		expect(dateButton.className).not.toMatch(/min-w-36/)
		expect(dateButton).toHaveTextContent("November 11th, 2026")
		expect(dateButton.querySelector("span")).toHaveClass("truncate")

		const timeInput = screen.getByLabelText("Payment time (PHT)")
		expect(timeInput).toHaveValue("10:00")
		expect(timeInput).toHaveClass("min-w-0")
		expect(timeInput.parentElement).toHaveClass("flex", "min-w-0", "items-center")
		expect(screen.getByLabelText("AM or PM")).toBeVisible()
	})

	it("keeps compact pickers on the same stacked grid with tighter gap", () => {
		render(
			<DateTimePicker
				id="schedule"
				date="2026-11-10"
				time="10:00"
				onChange={vi.fn()}
				dateLabel={null}
				timeLabel={null}
				ariaLabel="Schedule"
				size="sm"
			/>
		)

		const dateButton = screen.getByRole("button", { name: "Schedule date" })
		const root = dateButton.closest("div[class*='grid']")
		expect(root).toHaveClass("grid", "min-w-0", "grid-cols-1", "gap-2", "sm:grid-cols-2")
		expect(dateButton).toHaveClass("w-full", "min-w-0")
		expect(screen.getByLabelText("Schedule time")).toHaveClass("min-w-0")
	})

	it("does not clear parent time while typing an incomplete hh:mm", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(
			<DateTimePicker
				id="quote-schedule"
				date="2026-11-23"
				time="09:00"
				onChange={onChange}
				dateLabel={null}
				timeLabel={null}
				ariaLabel="Schedule"
			/>
		)

		const timeInput = screen.getByLabelText("Schedule time")
		await user.clear(timeInput)
		expect(onChange).not.toHaveBeenCalled()

		await user.type(timeInput, "091")
		expect(timeInput).toHaveValue("09:1")
		expect(onChange).not.toHaveBeenCalled()

		await user.type(timeInput, "5")
		expect(timeInput).toHaveValue("09:15")
		expect(onChange).toHaveBeenCalledWith({ date: "2026-11-23", time: "09:15" })
	})

	it("normalizes partial time on blur and clears parent when blur yields empty", () => {
		const onChange = vi.fn()
		render(
			<DateTimePicker
				id="quote-schedule-blur"
				date="2026-11-23"
				time="09:00"
				onChange={onChange}
				dateLabel={null}
				timeLabel={null}
				ariaLabel="Schedule"
			/>
		)

		const timeInput = screen.getByLabelText("Schedule time")
		fireEvent.change(timeInput, { target: { value: "09:3" } })
		expect(onChange).not.toHaveBeenCalled()
		fireEvent.blur(timeInput)
		expect(timeInput).toHaveValue("09:30")
		expect(onChange).toHaveBeenCalledWith({ date: "2026-11-23", time: "09:30" })

		onChange.mockClear()
		fireEvent.change(timeInput, { target: { value: "" } })
		fireEvent.blur(timeInput)
		expect(timeInput).toHaveValue("")
		expect(onChange).toHaveBeenCalledWith({ date: "2026-11-23", time: "" })
	})
})
