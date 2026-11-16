import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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
	describe("Play all (queue)", () => {
		const part = (n: number) =>
			({
				...(recording as object),
				id: `recording-${n}`,
				fileObjectId: `file-${n}`,
				fileName: `part-${n}.mp4`,
			}) as never
		const queue = [part(1), part(2), part(3)]

		function renderQueue() {
			vi.mocked(resolveRecordingPlaybackUrl).mockImplementation(async id => `https://cdn/${id}.mp4`)
			return render(
				<RecordingPreviewDialog recording={null} queue={queue} open onOpenChange={vi.fn()} />
			)
		}

		it("starts at Part 1 and disables Previous there", async () => {
			renderQueue()
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			expect(resolveRecordingPlaybackUrl).toHaveBeenLastCalledWith("file-1")
			expect(screen.getByText("Part 1 of 3")).toBeInTheDocument()
			expect(screen.getByRole("button", { name: /Previous part/ })).toBeDisabled()
			expect(screen.getByRole("button", { name: /Next part/ })).toBeEnabled()
			// Play all starts by itself, part 1 included.
			expect(document.querySelector("video")).toHaveAttribute("autoplay")
		})

		it("plays the next part when the current one ends, and stops after the last", async () => {
			renderQueue()
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			fireEvent.ended(document.querySelector("video")!)
			await waitFor(() => expect(resolveRecordingPlaybackUrl).toHaveBeenLastCalledWith("file-2"))
			await waitFor(() =>
				expect(document.querySelector("video")).toHaveAttribute("src", "https://cdn/file-2.mp4")
			)
			expect(screen.getByText("Part 2 of 3")).toBeInTheDocument()
			fireEvent.ended(document.querySelector("video")!)
			await waitFor(() =>
				expect(document.querySelector("video")).toHaveAttribute("src", "https://cdn/file-3.mp4")
			)
			expect(screen.getByRole("button", { name: /Next part/ })).toBeDisabled()
			fireEvent.ended(document.querySelector("video")!)
			expect(screen.getByText("Part 3 of 3")).toBeInTheDocument()
		})

		it("shows the list's own part labels when the queue skips parts", async () => {
			vi.mocked(resolveRecordingPlaybackUrl).mockImplementation(async id => `https://cdn/${id}.mp4`)
			render(
				<RecordingPreviewDialog
					recording={null}
					queue={[part(1), part(3)]}
					partLabels={["Part 1 of 3", "Part 3 of 3"]}
					open
					onOpenChange={vi.fn()}
				/>
			)
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			expect(screen.getAllByText(/Part 1 of 3/).length).toBeGreaterThan(0)
			expect(screen.queryByText("Part 1 of 2")).not.toBeInTheDocument()

			await userEvent.click(screen.getByRole("button", { name: /Next part/ }))
			await waitFor(() => expect(screen.getAllByText(/Part 3 of 3/).length).toBeGreaterThan(0))
			expect(screen.queryByText("Part 2 of 2")).not.toBeInTheDocument()
		})

		it("moves with Next part and Previous part", async () => {
			renderQueue()
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			await userEvent.click(screen.getByRole("button", { name: /Next part/ }))
			await waitFor(() => expect(screen.getByText("Part 2 of 3")).toBeInTheDocument())
			await userEvent.click(screen.getByRole("button", { name: /Previous part/ }))
			await waitFor(() => expect(screen.getByText("Part 1 of 3")).toBeInTheDocument())
		})

		it("shows no queue controls for a single recording", async () => {
			vi.mocked(resolveRecordingPlaybackUrl).mockResolvedValueOnce("https://cdn/one.mp4")
			render(<RecordingPreviewDialog recording={recording} open onOpenChange={vi.fn()} />)
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			expect(screen.queryByRole("button", { name: /Next part/ })).not.toBeInTheDocument()
			// A single recording still waits for the user to press Play.
			expect(document.querySelector("video")).not.toHaveAttribute("autoplay")
		})

		it("does not reload the playing part when a refetch hands back new objects for the same files", async () => {
			vi.mocked(resolveRecordingPlaybackUrl).mockClear()
			vi.mocked(resolveRecordingPlaybackUrl).mockImplementation(async id => `https://cdn/${id}.mp4`)
			const { rerender } = render(
				<RecordingPreviewDialog recording={null} queue={queue} open onOpenChange={vi.fn()} />
			)
			await waitFor(() => expect(document.querySelector("video")).toBeInTheDocument())
			expect(resolveRecordingPlaybackUrl).toHaveBeenCalledTimes(1)

			rerender(
				<RecordingPreviewDialog
					recording={null}
					queue={[part(1), part(2), part(3)]}
					open
					onOpenChange={vi.fn()}
				/>
			)

			expect(resolveRecordingPlaybackUrl).toHaveBeenCalledTimes(1)
			expect(document.querySelector("video")).toBeInTheDocument()
		})
	})
})
