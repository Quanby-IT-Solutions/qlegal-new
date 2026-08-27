import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AppointmentMeetingConnectionIssueDialog } from "./appointment-meeting-content"

describe("AppointmentMeetingConnectionIssueDialog", () => {
	it("shows user-friendly recovery actions without local development details", async () => {
		const retry = vi.fn()

		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				error="Could not start video source"
				onRetry={retry}
			/>
		)

		expect(screen.getByRole("dialog", { name: "Meeting connection needs attention" })).toBeVisible()
		expect(screen.queryByText("Could not start video source")).not.toBeInTheDocument()
		expect(
			screen.getByText(/check your camera and microphone permissions/i)
		).toBeVisible()
		expect(
			screen.getAllByText(/make sure a working camera and microphone are available/i).length
		).toBeGreaterThan(0)
		expect(screen.queryByRole("link", { name: "Open session lobby" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Back to appointments" })).toHaveAttribute(
			"href",
			"/appointments"
		)

		expect(screen.queryByText("LIVEKIT_URL")).not.toBeInTheDocument()
		expect(screen.queryByText("SESSION_DEV_RELAX_IDENTITY=true")).not.toBeInTheDocument()
		expect(screen.queryByText("Show technical details")).not.toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(retry).toHaveBeenCalledTimes(1)
	})
})
