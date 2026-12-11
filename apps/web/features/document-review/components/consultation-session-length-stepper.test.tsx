import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { ConsultationSessionLengthStepper } from "./consultation-session-length-stepper"

function Harness({
	initialMinutes = 30,
	disabled = false,
}: {
	initialMinutes?: number
	disabled?: boolean
}) {
	const [minutes, setMinutes] = useState(initialMinutes)
	return (
		<ConsultationSessionLengthStepper
			minutes={minutes}
			onMinutesChange={setMinutes}
			disabled={disabled}
		/>
	)
}

describe("ConsultationSessionLengthStepper", () => {
	it("renders the duration on its own line, away from the step buttons", () => {
		render(<Harness />)

		expect(screen.getByText("Session length")).toBeInTheDocument()
		const duration = screen.getByText("30 minutes")
		expect(duration).toHaveClass("shrink-0", "whitespace-nowrap")
		expect(duration).not.toHaveClass("flex-1")
		expect(duration.parentElement).toHaveClass("flex-col", "sm:flex-row")

		const add = screen.getByRole("button", { name: "Add 30 min" })
		const remove = screen.getByRole("button", { name: "Remove 30 min" })
		expect(add).toBeEnabled()
		expect(remove).toBeDisabled()
		expect(add.parentElement).toHaveClass("flex", "flex-wrap", "gap-2")
		expect(
			screen.getByText("1 Qredit per 30 minutes. You can extend up to 3 hours.")
		).toBeInTheDocument()
	})

	it("steps the duration up and down in 30-minute increments", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		await user.click(screen.getByRole("button", { name: "Add 30 min" }))
		expect(screen.getByText("1 hour")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Add 30 min" }))
		expect(screen.getByText("1 hour 30 minutes")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Remove 30 min" }))
		expect(screen.getByText("1 hour")).toBeInTheDocument()
	})

	it("disables Remove at 30 minutes and Add at 3 hours", () => {
		const { rerender } = render(
			<ConsultationSessionLengthStepper minutes={30} onMinutesChange={() => {}} />
		)
		expect(screen.getByRole("button", { name: "Remove 30 min" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Add 30 min" })).toBeEnabled()

		rerender(<ConsultationSessionLengthStepper minutes={180} onMinutesChange={() => {}} />)
		expect(screen.getByText("3 hours")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Add 30 min" })).toBeDisabled()
		expect(screen.getByRole("button", { name: "Remove 30 min" })).toBeEnabled()
	})

	it("shows the client-chosen length without edit buttons when read-only", () => {
		render(
			<ConsultationSessionLengthStepper minutes={60} onMinutesChange={() => {}} readOnly />
		)

		expect(screen.getByText("1 hour")).toBeInTheDocument()
		expect(screen.getByText(/Set by the client/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Add 30 min" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Remove 30 min" })).not.toBeInTheDocument()
	})
})
