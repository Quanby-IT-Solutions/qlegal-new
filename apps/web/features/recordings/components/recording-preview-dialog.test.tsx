import { act, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"

import { RecordingPreviewDialog } from "./recording-preview-dialog"

vi.mock("@/features/appointments/lib/resolve-recording-playback-url", () => ({
	resolveRecordingPlaybackUrl: vi.fn(),
}))

const recording = {
	id: "recording-1",
	appointmentId: "appointment-1",
	appointmentTitle: "Signing appointment",
	fileObjectId: "file-1",
	fileName: "signing-session.mp4",
	linkedAt: "2026-08-12T07:00:00.000Z",
	sizeBytes: 1024,
} as never

function deferred<T>() {
	let resolve: (value: T) => void
	const promise = new Promise<T>(res => {
		resolve = res
	})

	return { promise, resolve: resolve! }
}

describe("RecordingPreviewDialog", () => {
	it("shows preparation before rendering the resolved video and download", async () => {
		const playback = deferred<string>()
		vi.mocked(resolveRecordingPlaybackUrl).mockReturnValueOnce(playback.promise)

		render(<RecordingPreviewDialog recording={recording} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Preparing playback…")).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Download" })).not.toBeInTheDocument()
		expect(resolveRecordingPlaybackUrl).toHaveBeenCalledWith("file-1")

		await act(async () => {
			playback.resolve("https://example.com/signing-session.mp4")
			await playback.promise
		})

		await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
		expect(document.querySelector("video")).toHaveAttribute(
			"src",
			"https://example.com/signing-session.mp4"
		)
		const download = screen.getByRole("link", { name: "Download" })
		expect(download).toHaveAttribute("href", "https://example.com/signing-session.mp4")
		expect(download).toHaveAttribute("download", "signing-session.mp4")
	})

	it("shows the playback error when URL resolution rejects", async () => {
		vi.mocked(resolveRecordingPlaybackUrl).mockRejectedValueOnce(
			new Error("Recording is unavailable.")
		)

		render(<RecordingPreviewDialog recording={recording} open onOpenChange={vi.fn()} />)

		expect(await screen.findByText("Recording is unavailable.")).toBeInTheDocument()
		expect(document.querySelector("video")).not.toBeInTheDocument()
	})

	it("revokes a resolved blob URL when the dialog closes", async () => {
		const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL")
		vi.mocked(resolveRecordingPlaybackUrl).mockResolvedValueOnce("blob:recording-preview")

		const { rerender } = render(
			<RecordingPreviewDialog recording={recording} open onOpenChange={vi.fn()} />
		)

		await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
		rerender(<RecordingPreviewDialog recording={recording} open={false} onOpenChange={vi.fn()} />)

		expect(revokeObjectURL).toHaveBeenCalledWith("blob:recording-preview")
	})

	it("revokes a blob URL that resolves after the dialog is cancelled", async () => {
		const playback = deferred<string>()
		const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL")
		vi.mocked(resolveRecordingPlaybackUrl).mockReturnValueOnce(playback.promise)

		const { unmount } = render(
			<RecordingPreviewDialog recording={recording} open onOpenChange={vi.fn()} />
		)
		unmount()

		await act(async () => {
			playback.resolve("blob:cancelled-recording-preview")
			await playback.promise
		})

		await waitFor(() => {
			expect(revokeObjectURL).toHaveBeenCalledWith("blob:cancelled-recording-preview")
		})
	})
})
