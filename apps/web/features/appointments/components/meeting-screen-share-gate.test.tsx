import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MeetingScreenShareRequiredGuard } from "./meeting-screen-share-gate"

let screenShareEnabled = false
const setScreenShareEnabled = vi.fn()

vi.mock("@livekit/components-react", () => ({
	useLocalParticipant: () => ({
		isScreenShareEnabled: screenShareEnabled,
		localParticipant: {
			setScreenShareEnabled,
		},
	}),
}))

vi.mock("sonner", () => ({
	toast: {
		error: vi.fn(),
	},
}))

describe("MeetingScreenShareRequiredGuard", () => {
	beforeEach(() => {
		screenShareEnabled = false
		setScreenShareEnabled.mockReset()
	})

	it("starts screen sharing only after the user clicks the join blocker action", async () => {
		setScreenShareEnabled.mockResolvedValue(undefined)

		render(
			<MeetingScreenShareRequiredGuard requireScreenShare>
				<div>Meeting room</div>
			</MeetingScreenShareRequiredGuard>
		)

		expect(screen.getByRole("alertdialog", { name: "Share a tab to continue" })).toBeVisible()
		expect(setScreenShareEnabled).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: "Share tab" }))

		await waitFor(() => expect(setScreenShareEnabled).toHaveBeenCalledWith(true))

		await waitFor(() => {
			expect(
				screen.queryByRole("alertdialog", { name: "Share a tab to continue" })
			).not.toBeInTheDocument()
		})
	})

	it("does not auto-open the browser share picker again after screen sharing stops", async () => {
		screenShareEnabled = true
		setScreenShareEnabled.mockResolvedValue(undefined)

		const { rerender } = render(
			<MeetingScreenShareRequiredGuard requireScreenShare>
				<div>Meeting room</div>
			</MeetingScreenShareRequiredGuard>
		)

		expect(setScreenShareEnabled).not.toHaveBeenCalled()

		screenShareEnabled = false
		rerender(
			<MeetingScreenShareRequiredGuard requireScreenShare>
				<div>Meeting room</div>
			</MeetingScreenShareRequiredGuard>
		)

		await waitFor(() => {
			expect(screen.getByText("Meeting room")).toBeVisible()
		})
		expect(setScreenShareEnabled).not.toHaveBeenCalled()
	})
})
