import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
} from "@repo/contracts"

import { SessionDurationPicker } from "./session-duration-picker"

describe("SessionDurationPicker", () => {
	it("shows the default 30 minutes and extension notice, without the recommendation box", () => {
		render(<SessionDurationPicker value={30} onChange={() => {}} documentCount={1} />)

		expect(screen.getByRole("heading", { name: "Choose Your Session Duration" })).toBeInTheDocument()
		expect(screen.queryByText("Recommended Session Duration")).not.toBeInTheDocument()
		expect(screen.queryByText(REN_SESSION_DURATION_ADVISORY)).not.toBeInTheDocument()
		expect(screen.queryByText(REN_SESSION_DURATION_ADVISORY_EXTENSION)).not.toBeInTheDocument()
		expect(screen.getByRole("radio", { name: /30 Minutes/i })).toHaveAttribute(
			"aria-checked",
			"true"
		)
		expect(
			screen.getByText(/extend an ongoing REN session|request an extension of 30 minutes/i)
		).toBeInTheDocument()
		expect(screen.getByText(/Additional fees apply/i)).toBeInTheDocument()
	})

	it("recommends a longer session when 3 or more documents are uploaded", () => {
		render(<SessionDurationPicker value={30} onChange={() => {}} documentCount={3} />)

		expect(screen.getByText(/You uploaded 3 documents/i)).toBeInTheDocument()
		expect(screen.getByRole("radio", { name: /1 Hour/i })).toHaveTextContent(/rec/i)
		expect(screen.getByRole("radio", { name: /2 Hours/i })).toHaveTextContent(/rec/i)
	})

	it("lets the client pick 1 hour or 2 hours", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(<SessionDurationPicker value={30} onChange={onChange} documentCount={2} />)

		await user.click(screen.getByRole("radio", { name: /1 Hour/i }))
		expect(onChange).toHaveBeenCalledWith(60)

		await user.click(screen.getByRole("radio", { name: /2 Hours/i }))
		expect(onChange).toHaveBeenCalledWith(120)
	})

	it("mobile compact: a Session duration heading without the recommendation info button", () => {
		render(<SessionDurationPicker value={30} onChange={() => {}} documentCount={5} mobileCompact />)
		expect(screen.getByRole("heading", { name: /Session duration/ })).toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Recommended session duration" })
		).not.toBeInTheDocument()
		expect(screen.queryByRole("tooltip", { hidden: true })).not.toBeInTheDocument()
		expect(screen.queryByText("Recommended Session Duration")).not.toBeInTheDocument()
	})
})
