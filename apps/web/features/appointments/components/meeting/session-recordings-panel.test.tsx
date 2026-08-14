import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SessionRecordingsPanel } from "./session-recordings-panel"

const { recordingPreviewDialog } = vi.hoisted(() => ({
	recordingPreviewDialog: vi.fn(({ open }: { open: boolean }) =>
		open ? <div data-testid="recording-preview-dialog">Preview loaded</div> : null
	),
}))

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: recordingPreviewDialog,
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
		recordingPreviewDialog.mockClear()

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
		await act(async () => {
			await vi.dynamicImportSettled()
		})
		expect(recordingPreviewDialog).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: /view/i }))
		await act(async () => {
			await vi.dynamicImportSettled()
		})

		expect(screen.getByTestId("recording-preview-dialog")).toBeInTheDocument()
		expect(recordingPreviewDialog).toHaveBeenCalledWith(
			expect.objectContaining({ open: true }),
			undefined
		)
	})
})
