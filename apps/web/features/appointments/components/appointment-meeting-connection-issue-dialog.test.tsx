import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MEETING_LOCATION_ISSUE_MESSAGE } from "../lib/meeting-connection-issue"
import { AppointmentMeetingConnectionIssueDialog } from "./appointment-meeting-content"

describe("AppointmentMeetingConnectionIssueDialog", () => {
	it("shows camera and microphone recovery actions for a media failure", async () => {
		const retry = vi.fn()

		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				lobbyHref="/appointments/apt_123/lobby"
				error="Could not start video source"
				onRetry={retry}
			/>
		)

		expect(screen.getByRole("dialog", { name: "Meeting connection needs attention" })).toBeVisible()
		expect(screen.queryByText("Could not start video source")).not.toBeInTheDocument()
		expect(screen.getByText(/check your camera and microphone permissions/i)).toBeVisible()
		expect(
			screen.getAllByText(/make sure a working camera and microphone are available/i).length
		).toBeGreaterThan(0)
		expect(screen.queryByRole("link", { name: "Go to lobby" })).not.toBeInTheDocument()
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

	it("shows the location error and sends the person to the lobby", () => {
		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				lobbyHref="/appointments/apt_123/lobby"
				error="Location not verified. Complete the lobby location check, then try again."
				onRetry={vi.fn()}
			/>
		)

		expect(screen.getByText(MEETING_LOCATION_ISSUE_MESSAGE)).toBeVisible()
		expect(
			screen.queryByText(/check your camera and microphone permissions/i)
		).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Go to lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("shows a liveness lobby-check failure and uses Go to lobby as the primary action", () => {
		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				lobbyHref="/appointments/apt_123/lobby"
				error="Lobby check failed: identity_required - Complete today's liveness check in the session lobby before joining."
				onRetry={vi.fn()}
			/>
		)

		expect(
			screen.getByText("Complete today's liveness check in the session lobby before joining.")
		).toBeVisible()
		expect(screen.getByRole("link", { name: "Go to lobby" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
	})

	it("shows identity and expired-ID copy without blaming the camera", () => {
		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				lobbyHref="/appointments/apt_123/lobby"
				error="Lobby check failed: identity_required - Your government-issued ID has expired. Complete identity verification again with your renewed ID."
				onRetry={vi.fn()}
			/>
		)

		expect(screen.getByText(/government-issued ID has expired/i)).toBeVisible()
		expect(screen.queryByText(/camera and microphone permissions/i)).not.toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Go to lobby" })).toBeVisible()
	})

	it("keeps Try again for a signer slot that is not open yet", () => {
		const scheduled =
			"It is not your signing time yet. You can join from Dec 7, 2026, 9:00 PM (scheduled Dec 7, 2026, 9:00 PM)."
		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				lobbyHref="/appointments/apt_123/lobby"
				error={scheduled}
				onRetry={vi.fn()}
			/>
		)

		expect(screen.getByText(scheduled)).toBeVisible()
		expect(screen.getByRole("button", { name: "Try again" })).toBeVisible()
		expect(screen.queryByRole("link", { name: "Go to lobby" })).not.toBeInTheDocument()
	})

	it("uses a generic connection message for unknown failures and hides technical details", () => {
		render(
			<AppointmentMeetingConnectionIssueDialog
				appointmentsHomeHref="/appointments"
				error="LIVEKIT_URL is not set. SESSION_DEV_RELAX_IDENTITY=true"
				onRetry={vi.fn()}
			/>
		)

		expect(screen.getByText(/we could not open the video room/i)).toBeVisible()
		expect(screen.queryByText("LIVEKIT_URL")).not.toBeInTheDocument()
		expect(screen.queryByText("SESSION_DEV_RELAX_IDENTITY=true")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Try again" })).toBeVisible()
	})
})
