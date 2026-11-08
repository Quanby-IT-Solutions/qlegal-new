/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { CONSULTATION_SLOT_TAKEN_MESSAGE } from "@repo/contracts"

import { ConsultationSchedulePicker } from "./consultation-schedule-picker"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useEnpOpenSlotsQuery: () => ({
		data: {
			slots: ["2099-11-07T07:30:00.000Z", "2099-11-07T08:00:00.000Z"],
		},
		isPending: false,
		isError: false,
		refetch: vi.fn(),
	}),
}))

describe("ConsultationSchedulePicker slot conflict", () => {
	it("keeps the default helper copy when there is no error", () => {
		render(
			<ConsultationSchedulePicker
				value="2099-11-07T07:30:00.000Z"
				onChange={() => {}}
				durationMinutes={30}
				enpId="enp_1"
			/>
		)

		expect(screen.getByRole("heading", { name: "When should we meet?" })).not.toHaveClass(
			"text-destructive"
		)
		expect(screen.getByText(/Pick your preferred date and time/i)).toBeInTheDocument()
		expect(screen.queryByRole("alert")).not.toBeInTheDocument()
	})

	it("turns the schedule section red and shows the rewritten conflict copy", () => {
		render(
			<ConsultationSchedulePicker
				value="2099-11-07T07:30:00.000Z"
				onChange={() => {}}
				durationMinutes={30}
				enpId="enp_1"
				error={CONSULTATION_SLOT_TAKEN_MESSAGE}
			/>
		)

		expect(screen.getByRole("heading", { name: "When should we meet?" })).toHaveClass(
			"text-destructive"
		)
		expect(screen.getByRole("alert")).toHaveTextContent(CONSULTATION_SLOT_TAKEN_MESSAGE)
		expect(screen.queryByText(/Pick your preferred date and time/i)).not.toBeInTheDocument()
		expect(document.getElementById("consultation-schedule")).toHaveAttribute(
			"aria-invalid",
			"true"
		)
	})

	it("clears the conflict state when the client picks another slot", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(
			<ConsultationSchedulePicker
				value="2099-11-07T07:30:00.000Z"
				onChange={onChange}
				durationMinutes={30}
				enpId="enp_1"
				error={CONSULTATION_SLOT_TAKEN_MESSAGE}
			/>
		)

		await user.click(screen.getByRole("button", { name: /4:00\s*PM/i }))
		expect(onChange).toHaveBeenCalledWith("2099-11-07T08:00:00.000Z")
	})
})
