import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MeetingCameraOffWarningGuard } from "./meeting-camera-gate"

let cameraEnabled = true
const setCameraEnabled = vi.fn()
const localParticipant = { setCameraEnabled }

vi.mock("@livekit/components-react", () => ({
	useLocalParticipant: () => ({
		isCameraEnabled: cameraEnabled,
		localParticipant,
	}),
}))

describe("MeetingCameraOffWarningGuard", () => {
	beforeEach(() => {
		cameraEnabled = true
		setCameraEnabled.mockReset()
	})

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
		expect(screen.queryByRole("button", { name: "Turn off camera anyway" })).not.toBeInTheDocument()
	})

	it("shows the required-camera warning when capture is denied and keeps the controls mounted", async () => {
		cameraEnabled = false
		setCameraEnabled.mockRejectedValue(new DOMException("Permission denied", "NotAllowedError"))

		render(
			<MeetingCameraOffWarningGuard requireCamera>
				<button type="button" data-lk-source="camera">
					Camera
				</button>
			</MeetingCameraOffWarningGuard>
		)

		expect(await screen.findByText(/Camera permission was blocked/)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Camera", hidden: true })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Got it" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Turn off camera anyway" })).not.toBeInTheDocument()
		expect(setCameraEnabled).toHaveBeenCalledWith(true)
	})
})
