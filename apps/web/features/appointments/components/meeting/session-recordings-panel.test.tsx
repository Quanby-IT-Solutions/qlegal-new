import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SessionRecordingsPanel } from "./session-recordings-panel"

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: ({ open }: { open: boolean }) =>
		open ? <div data-testid="recording-preview-dialog">Preview loaded</div> : null,
}))

const recording = {
	id: "rec-1",
	appointmentId: "apt-1",
	appointmentTitle: "Appointment recording",
	fileObjectId: "file-1",
	fileName: "session.mp4",
	linkedAt: "2026-08-12T07:00:00.000Z",
	sizeBytes: 1024,
} as never

describe("SessionRecordingsPanel", () => {
	it("renders the recording list before opening preview behavior", async () => {
		render(
			<SessionRecordingsPanel
				variant="library"
				showHeader={false}
				recordings={[recording]}
				getRecordingHref={fileObjectId => `/api/v1/files/${fileObjectId}`}
			/>
		)

		expect(screen.getByText("Appointment recording")).toBeInTheDocument()
		expect(screen.queryByTestId("recording-preview-dialog")).not.toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /view/i }))

		expect(screen.getByTestId("recording-preview-dialog")).toBeInTheDocument()
	})
})
