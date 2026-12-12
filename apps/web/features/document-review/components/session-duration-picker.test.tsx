import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
} from "@repo/contracts"

import { SessionDurationPicker } from "./session-duration-picker"

describe("SessionDurationPicker", () => {
	it("shows the advisory, default 30 minutes, and extension notice", () => {
		render(
			<SessionDurationPicker value={30} onChange={() => {}} documentCount={1} />
		)

		expect(screen.getByRole("heading", { name: "Choose Your Session Duration" })).toBeInTheDocument()
		expect(screen.getByText("Recommended Session Duration")).toBeInTheDocument()
		expect(screen.getByText(REN_SESSION_DURATION_ADVISORY)).toBeInTheDocument()
		expect(screen.getByText(REN_SESSION_DURATION_ADVISORY_EXTENSION)).toBeInTheDocument()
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
		render(
			<SessionDurationPicker value={30} onChange={() => {}} documentCount={3} />
		)

		expect(
			screen.getByText(/You uploaded 3 documents/i)
		).toBeInTheDocument()
		expect(screen.getByRole("radio", { name: /1 Hour/i })).toHaveTextContent(/rec/i)
		expect(screen.getByRole("radio", { name: /2 Hours/i })).toHaveTextContent(/rec/i)
	})

	it("lets the client pick 1 hour or 2 hours", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(
			<SessionDurationPicker value={30} onChange={onChange} documentCount={2} />
		)

		await user.click(screen.getByRole("radio", { name: /1 Hour/i }))
		expect(onChange).toHaveBeenCalledWith(60)

		await user.click(screen.getByRole("radio", { name: /2 Hours/i }))
		expect(onChange).toHaveBeenCalledWith(120)
	})

	it("mobile compact: a Session duration heading whose info button toggles the recommendation", async () => {
		const user = userEvent.setup()
		render(<SessionDurationPicker value={30} onChange={() => {}} documentCount={5} mobileCompact />)
		expect(screen.getByRole("heading", { name: /Session duration/ })).toBeInTheDocument()
		expect(screen.getByText("Choose how long to book.", { exact: false })).toHaveClass(
			"max-md:hidden"
		)
		const info = screen.getByRole("button", { name: "Recommended session duration" })
		const tip = screen.getByRole("tooltip", { hidden: true })
		expect(info).toHaveAttribute("aria-expanded", "false")
		expect(tip).not.toBeVisible()
		await user.click(info)
		expect(info).toHaveAttribute("aria-expanded", "true")
		expect(tip).toBeVisible()
		expect(tip).toHaveTextContent("Recommended Session Duration")
		expect(tip).toHaveTextContent(REN_SESSION_DURATION_ADVISORY)
		expect(tip).toHaveTextContent(REN_SESSION_DURATION_ADVISORY_EXTENSION)
		await user.click(info)
		expect(tip).not.toBeVisible()
	})
})
