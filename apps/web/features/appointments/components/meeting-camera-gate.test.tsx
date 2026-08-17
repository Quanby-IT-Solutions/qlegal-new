import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MeetingCameraOffWarningGuard } from "./meeting-camera-gate"

vi.mock("@livekit/components-react", () => ({
	useLocalParticipant: () => ({
		isCameraEnabled: true,
		localParticipant: {
			setCameraEnabled: vi.fn(),
		},
	}),
}))

describe("MeetingCameraOffWarningGuard", () => {
	it("renders the required-camera acknowledgement action at full width", async () => {
		render(
			<MeetingCameraOffWarningGuard requireCamera>
				<button type="button" data-lk-source="camera">
					Camera
				</button>
			</MeetingCameraOffWarningGuard>
		)

		await userEvent.click(screen.getByRole("button", { name: "Camera" }))

		const action = screen.getByRole("button", { name: "Got it" })
		const footer = action.closest('[data-slot="alert-dialog-footer"]')

		expect(footer).toHaveClass("group-data-[size=sm]/alert-dialog-content:grid-cols-1")
		expect(action).toHaveClass("w-full")
	})
})
