import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AppointmentMeetingConnectionIssueDialog } from "./appointment-meeting-content"

describe("AppointmentMeetingConnectionIssueDialog", () => {
	it("shows recovery actions and keeps LiveKit setup details secondary", async () => {
		const retry = vi.fn()

		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentId="apt_123"
				appointmentsHomeHref="/appointments"
				error="Could not start video source"
				onRetry={retry}
			/>
		)

		expect(screen.getByRole("dialog", { name: "Meeting connection needs attention" })).toBeVisible()
		expect(screen.getByText("Could not start video source")).toBeVisible()
		expect(screen.getByRole("link", { name: "Open session lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getByRole("link", { name: "Back to appointments" })).toHaveAttribute(
			"href",
			"/appointments"
		)

		expect(screen.getByText("LIVEKIT_URL")).not.toBeVisible()
		await userEvent.click(screen.getByText("Show technical details"))
		expect(screen.getByText("LIVEKIT_URL")).toBeVisible()
		expect(screen.getByText("SESSION_DEV_RELAX_IDENTITY=true")).toBeVisible()

		await userEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(retry).toHaveBeenCalledTimes(1)
	})
})
