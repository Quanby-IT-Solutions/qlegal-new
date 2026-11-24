import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { MeetingRecording } from "@repo/contracts"

import { groupRecordingsByRun, SessionRecordingsPanel } from "./session-recordings-panel"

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

const secondRecording = {
	...recording,
	id: "rec-2",
	fileObjectId: "file-2",
	fileName: "session-part-2.mp4",
	appointmentTitle: "Appointment recording (part 2)",
} as never

describe("SessionRecordingsPanel", () => {
	it("renders the recording list before opening preview behavior", async () => {
		recordingPreviewDialog.mockClear()

		render(
			<SessionRecordingsPanel
				variant="library"
				showHeader={false}
				recordings={[recording, secondRecording]}
				getRecordingHref={fileObjectId => `/api/v1/files/${fileObjectId}`}
			/>
		)

		expect(screen.getByText("Appointment recording")).toBeInTheDocument()
		expect(screen.getByText("Appointment recording (part 2)")).toBeInTheDocument()
		const titles = screen.getAllByText(/Appointment recording/)
		expect(titles.map(node => node.textContent)).toEqual([
			"Appointment recording",
			"Appointment recording (part 2)",
		])
		expect(screen.queryByTestId("recording-preview-dialog")).not.toBeInTheDocument()
		await act(async () => {
			await vi.dynamicImportSettled()
		})
		expect(recordingPreviewDialog).not.toHaveBeenCalled()

		const viewButtons = screen.getAllByRole("button", { name: /^view part \d of 2$/i })
		expect(viewButtons).toHaveLength(2)
		await userEvent.click(viewButtons[0]!)
		await act(async () => {
			await vi.dynamicImportSettled()
		})

		expect(screen.getByTestId("recording-preview-dialog")).toBeInTheDocument()
		expect(recordingPreviewDialog).toHaveBeenCalledWith(
			expect.objectContaining({ open: true }),
			undefined
		)
	})

	describe("meetings (one per reschedule run)", () => {
		let counter = 0
		const rec = (
			run: number | null | undefined,
			title = "Appointment recording",
			linkedAt?: string
		) => {
			counter += 1
			return {
				...(recording as object),
				id: `rec-${counter}`,
				fileObjectId: `file-${counter}`,
				appointmentTitle: title,
				fileName: `session-${counter}.mp4`,
				linkedAt: linkedAt ?? `2026-08-12T0${Math.min(counter, 9)}:00:00.000Z`,
				...(run === undefined ? {} : { sessionRun: run }),
			} as never as MeetingRecording
		}
		const href = (fileObjectId: string) => `/api/v1/files/${fileObjectId}`
		const renderPanel = (
			recordings: MeetingRecording[],
			props: Partial<React.ComponentProps<typeof SessionRecordingsPanel>> = {}
		) =>
			render(
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={recordings}
					getRecordingHref={href}
					{...props}
				/>
			)
		const sectionTitles = () =>
			screen.queryAllByRole("heading", { level: 4 }).map(node => node.textContent)

		beforeEach(() => {
			counter = 0
		})

		it("lists the latest meeting first, then older ones in descending order, keeping every recording", () => {
			const groups = groupRecordingsByRun([rec(2), rec(1), rec(1), rec(3)])
			expect(groups.map(g => g.run)).toEqual([3, 2, 1])
			expect(groups.map(g => g.recordings.length)).toEqual([1, 1, 2])
		})

		it("numbers meetings by position among the visible ones, whatever the stored runs are (12.16, 12.20)", () => {
			expect(groupRecordingsByRun([rec(1), rec(3), rec(4)]).map(g => g.meetingNumber)).toEqual([
				3, 2, 1,
			])
			expect(groupRecordingsByRun([rec(5), rec(2), rec(1)]).map(g => g.meetingNumber)).toEqual([
				3, 2, 1,
			])
			// 0-based runs make no difference either.
			expect(groupRecordingsByRun([rec(0), rec(1)]).map(g => g.meetingNumber)).toEqual([2, 1])
		})

		it("titles the latest 'Meeting N' with a Latest badge and older ones '(before reschedule)'", () => {
			renderPanel([rec(4, "Newest"), rec(2), rec(2), rec(1)])
			expect(sectionTitles()).toEqual([
				"Meeting 3",
				"Meeting 2 (before reschedule)",
				"Meeting 1 (before reschedule)",
			])
			expect(screen.getAllByText("Latest")).toHaveLength(1)
			const latest = screen.getByRole("region", { name: "Meeting 3" })
			expect(within(latest).getByText("Latest")).toBeInTheDocument()
			expect(within(latest).getByText("Newest")).toBeInTheDocument()
			// The stored run numbers (4, 2, 1) are never shown.
			expect(screen.queryByText(/Meeting 4/)).not.toBeInTheDocument()
		})

		it("12.16: a meeting with no recording is not shown or counted", () => {
			// Stored runs 1, 2, 3 where run 2 has nothing: only two meetings, numbered 1 and 2.
			renderPanel([rec(3), rec(1)])
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
			expect(screen.queryByText(/Meeting 3/)).not.toBeInTheDocument()
		})

		it("12.17: one visible meeting shows no meeting chrome, and gains it when a second appears", () => {
			const first = rec(1)
			const { rerender } = renderPanel([first])
			expect(screen.queryByRole("region")).not.toBeInTheDocument()
			expect(screen.queryByText(/Meeting|reschedule|Latest/)).not.toBeInTheDocument()

			// The appointment was rescheduled twice but only run 3 recorded: still no chrome.
			rerender(
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={[rec(3)]}
					getRecordingHref={href}
				/>
			)
			expect(screen.queryByText(/Meeting|reschedule/)).not.toBeInTheDocument()

			rerender(
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={[rec(3), first]}
					getRecordingHref={href}
				/>
			)
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
		})

		it("12.18: the live row goes in a new latest meeting after a reschedule, numbered visible + 1", () => {
			renderPanel([rec(1, "Before"), rec(1)], { live: { run: 2 } })
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
			const latest = screen.getByRole("region", { name: "Meeting 2" })
			expect(within(latest).getByTestId("live-recording-row")).toBeInTheDocument()
			expect(within(latest).getByText("Latest")).toBeInTheDocument()
			expect(within(latest).getByText("Recording now")).toBeInTheDocument()
			expect(screen.getAllByTestId("live-recording-row")).toHaveLength(1)
		})

		it("12.18: the live row joins the same meeting when the run did not change (a new part)", () => {
			renderPanel([rec(2), rec(1)], { live: { run: 2 } })
			const latest = screen.getByRole("region", { name: "Meeting 2" })
			expect(within(latest).getByTestId("live-recording-row")).toBeInTheDocument()
			expect(within(latest).queryByText("Recording now")).not.toBeInTheDocument()
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
		})

		it("12.18: until the run is known the live row attaches to the highest visible meeting", () => {
			renderPanel([rec(1), rec(3)], { live: { run: null } })
			const latest = screen.getByRole("region", { name: "Meeting 2" })
			expect(within(latest).getByTestId("live-recording-row")).toBeInTheDocument()
			expect(screen.getAllByTestId("live-recording-row")).toHaveLength(1)
		})

		it("shows the live row alone, with no chrome and no empty message, when nothing is saved yet", () => {
			renderPanel([], { live: { run: 1 } })
			expect(screen.getByTestId("live-recording-row")).toBeInTheDocument()
			expect(screen.queryByText(/No recordings yet/)).not.toBeInTheDocument()
			expect(screen.queryByRole("region")).not.toBeInTheDocument()
		})

		it("12.19: removing a meeting's last recording renumbers by position and announces it", () => {
			const a = rec(1)
			const b = rec(2)
			const c = rec(3)
			const { rerender } = renderPanel([c, b, a])
			expect(sectionTitles()).toEqual([
				"Meeting 3",
				"Meeting 2 (before reschedule)",
				"Meeting 1 (before reschedule)",
			])
			expect(screen.getByRole("status")).toHaveTextContent("")

			// Delete the middle meeting's only recording.
			rerender(
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={[c, a]}
					getRecordingHref={href}
				/>
			)
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
			expect(screen.getByRole("status")).toHaveTextContent("Meeting numbers updated")
		})

		it("does not announce when a delete leaves the other meeting numbers unchanged", () => {
			const a = rec(1)
			const b = rec(2)
			const c = rec(3)
			const { rerender } = renderPanel([c, b, a])
			// Deleting the latest meeting's recording does not move the older numbers.
			rerender(
				<SessionRecordingsPanel
					variant="library"
					showHeader={false}
					recordings={[b, a]}
					getRecordingHref={href}
				/>
			)
			expect(screen.getByRole("status")).toHaveTextContent("")
		})

		it("treats a recording with no run as run 1, like the API default, so it joins the first meeting", () => {
			const groups = groupRecordingsByRun([rec(2), rec(null), rec(undefined)])
			expect(groups.map(g => [g.run, g.meetingNumber, g.recordings.length])).toEqual([
				[2, 2, 1],
				[1, 1, 2],
			])
		})

		it("12.21: shows every meeting, including pre-reschedule ones, to any viewer (the panel takes no role)", () => {
			renderPanel([rec(2), rec(1)], { variant: "session" })
			expect(sectionTitles()).toEqual(["Meeting 2", "Meeting 1 (before reschedule)"])
			// Earlier meetings are collapsed until expanded, but nothing is withheld.
			expect(screen.getAllByRole("button", { name: /^view /i })).toHaveLength(1)
			expect(
				screen.getByRole("button", { name: "Recordings of Meeting 1 (before reschedule)" })
			).toHaveAttribute("aria-expanded", "false")
		})

		it("expands the latest meeting by default and lets an older one be expanded", async () => {
			renderPanel([rec(2, "Latest one"), rec(1, "Older one")])
			expect(screen.getByText("Latest one")).toBeVisible()
			const toggle = screen.getByRole("button", {
				name: "Recordings of Meeting 1 (before reschedule)",
			})
			expect(toggle).toHaveAttribute("aria-controls")
			await userEvent.click(toggle)
			// The name is fixed; the state is carried by aria-expanded.
			expect(toggle).toHaveAttribute("aria-expanded", "true")
			expect(toggle).toHaveAccessibleName("Recordings of Meeting 1 (before reschedule)")
			expect(screen.getByText("Older one")).toBeVisible()
			expect(screen.getAllByRole("button", { name: /^view /i })).toHaveLength(2)
		})

		it("names each part's View, Download and Delete by part and meeting (spec §10)", () => {
			renderPanel(
				[
					rec(2, "A", "2026-08-12T08:00:00.000Z"),
					rec(2, "B", "2026-08-12T09:00:00.000Z"),
					rec(2, "C", "2026-08-12T10:00:00.000Z"),
					rec(1, "Old", "2026-08-10T08:00:00.000Z"),
				],
				{ onDeleteRecording: vi.fn() }
			)
			expect(screen.getByRole("button", { name: "View Part 2 of 3, Meeting 2" })).toBeVisible()
			expect(screen.getByRole("link", { name: "Download Part 2 of 3, Meeting 2" })).toBeVisible()
			expect(screen.getByRole("button", { name: "Delete Part 2 of 3, Meeting 2" })).toBeVisible()
			expect(screen.getByRole("button", { name: "View Part 1 of 3, Meeting 2" })).toBeVisible()
		})

		it("uses the empty-state copy from the spec, with no mention of the session ending", () => {
			renderPanel([])
			expect(
				screen.getByText("No recordings yet. Recordings appear here as they're saved.")
			).toBeInTheDocument()
			expect(screen.queryByText(/ends the session|after the notary/i)).not.toBeInTheDocument()
		})

		it("numbers parts within each meeting, oldest first, and restarts at 1 per meeting", async () => {
			renderPanel([
				rec(2, "Late part", "2026-08-12T09:00:00.000Z"),
				rec(2, "Early part", "2026-08-12T08:00:00.000Z"),
				rec(1, "Lone older", "2026-08-10T08:00:00.000Z"),
			])
			const latest = screen.getByRole("region", { name: "Meeting 2" })
			const titles = within(latest)
				.getAllByText(/part$/)
				.map(node => node.textContent)
			expect(titles).toEqual(["Early part", "Late part"])
			expect(within(latest).getByText(/Part 1 of 2/)).toBeInTheDocument()
			expect(within(latest).getByText(/Part 2 of 2/)).toBeInTheDocument()
			await userEvent.click(
				screen.getByRole("button", { name: "Recordings of Meeting 1 (before reschedule)" })
			)
			// A meeting with a single recording has no part label.
			expect(screen.queryByText(/Part 1 of 1/)).not.toBeInTheDocument()
		})

		it("shows an 'N meetings · M parts' badge in the header when there are several meetings", () => {
			renderPanel([rec(2), rec(2), rec(1)], { showHeader: true })
			expect(screen.getByText("2 meetings · 3 parts")).toBeInTheDocument()
		})
	})

	describe("delete confirmation", () => {
		const href = (fileObjectId: string) => `/api/v1/files/${fileObjectId}`

		it("asks first, and the confirm deletes only that recording", async () => {
			const onDelete = vi.fn()
			render(
				<SessionRecordingsPanel
					showHeader={false}
					recordings={[recording]}
					getRecordingHref={href}
					onDeleteRecording={onDelete}
				/>
			)
			await userEvent.click(screen.getByRole("button", { name: "Delete session.mp4" }))
			expect(onDelete).not.toHaveBeenCalled()
			expect(screen.getByText("Delete this recording?")).toBeInTheDocument()
			await userEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!)
			expect(onDelete).toHaveBeenCalledWith("file-1")
		})

		it("names the part when the meeting has several, and Cancel deletes nothing", async () => {
			const onDelete = vi.fn()
			render(
				<SessionRecordingsPanel
					showHeader={false}
					recordings={[recording, secondRecording]}
					getRecordingHref={href}
					onDeleteRecording={onDelete}
				/>
			)
			await userEvent.click(screen.getByRole("button", { name: "Delete Part 2 of 2" }))
			expect(screen.getByText("Delete Part 2 of 2?")).toBeInTheDocument()
			expect(
				screen.getByText(
					"This removes this part for everyone. Your other parts stay. This can't be undone."
				)
			).toBeInTheDocument()
			await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
			expect(onDelete).not.toHaveBeenCalled()
		})

		it("styles the confirm as the filled destructive action with a visible focus ring", async () => {
			render(
				<SessionRecordingsPanel
					showHeader={false}
					recordings={[recording]}
					getRecordingHref={href}
					onDeleteRecording={vi.fn()}
				/>
			)
			await userEvent.click(screen.getByRole("button", { name: "Delete session.mp4" }))
			const confirm = screen.getAllByRole("button", { name: "Delete" }).at(-1)!
			expect(confirm.className).toContain("bg-destructive")
			expect(confirm.className).toContain("text-white")
			expect(confirm.className).toContain("focus-visible:ring-ring/50")
		})
	})
})
