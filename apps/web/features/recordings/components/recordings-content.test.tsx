import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { MeetingRecording } from "@repo/contracts"

import { RecordingsContent } from "./recordings-content"

const profile = vi.hoisted(() => ({ data: undefined as unknown }))
const recordings = vi.hoisted(() => ({ data: [] as MeetingRecording[] }))
const deleteRecording = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => profile,
}))

vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({
		data: recordings.data,
		isLoading: false,
		isError: false,
	}),
	useDeleteMeetingRecordingGlobalMutation: () => ({
		isPending: false,
		variables: undefined,
		mutateAsync: deleteRecording,
	}),
	useMyRecordingAccessExtensionsQuery: () => ({
		data: { items: [] },
		isLoading: false,
		isError: false,
	}),
	useCreateRecordingAccessExtensionMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
		reset: vi.fn(),
	}),
	useSubmitRecordingAccessExtensionProofMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
	useCancelRecordingAccessExtensionMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/recordings/components/extend-recording-access-dialog", () => ({
	ExtendRecordingAccessDialog: () => null,
}))

const previewDialog = vi.hoisted(() => vi.fn())

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: (props: unknown) => {
		previewDialog(props)
		return null
	},
}))

vi.mock("@/features/profile/components/quanby-bank-accounts-list", () => ({
	QuanbyBankAccountsList: () => null,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentsQuery: () => ({ data: undefined, isPending: false }),
	selectAppointmentList: () => undefined,
}))

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "http://localhost:3001" },
}))

function availableRecording(overrides: Partial<MeetingRecording> = {}): MeetingRecording {
	return {
		id: "rec_1",
		appointmentId: "apt_1",
		appointmentTitle: "1AFFIDAVIT_OF_LOSS",
		fileObjectId: "file-1",
		mimeType: "video/mp4",
		linkedAt: "2026-10-26T09:30:00.000Z",
		fileName: "session.mp4",
		accessUntil: "2099-01-01T00:00:00.000Z",
		...overrides,
	}
}

describe("RecordingsContent", () => {
	/**
	 * The charges are the part an ENP comes back to check — a signer opting in costs them a
	 * Qredit, and so does opting in themselves. A single paragraph buried all of it.
	 */
	it("explains recording opt-in Qredit charges", async () => {
		profile.data = { role: "enp" }
		recordings.data = []
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Session Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				/video and screen-sharing recordings \(one or more\s+parts\), which are saved automatically as the session goes/
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
			)
		).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /learn more/i }))

		expect(screen.getByRole("heading", { name: "Qredit Charges" })).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the client opts in to recording")).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the ENP opts in to recording")).toBeInTheDocument()
		expect(
			screen.getByText(
				"Recording fees are fixed and do not depend on the duration of the recording."
			)
		).toBeInTheDocument()
	})

	/**
	 * Both sides can start a recording, and each tells the other. Showing a client the ENP's
	 * sentence would tell them someone else decides and that they will be informed — the
	 * opposite of what the control on their session does.
	 */
	it("tells each side who starts the recording and who is told", () => {
		profile.data = { role: "client" }
		recordings.data = []
		const { unmount } = render(<RecordingsContent />)

		expect(
			screen.getByText(
				"At the start of the session, the Client/Principal chooses to record the session and informs the ENP that recording and screen sharing will take place."
			)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /learn more/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Qredit Charges" })).not.toBeInTheDocument()
		unmount()

		profile.data = { role: "enp" }
		render(<RecordingsContent />)

		expect(
			screen.getByText(
				"At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
			)
		).toBeInTheDocument()
	})

	it("shows the empty-library copy when nothing has been saved", () => {
		profile.data = { role: "client" }
		recordings.data = []
		render(<RecordingsContent />)

		expect(
			screen.getByText("No recordings yet. Recordings appear here as they're saved.")
		).toBeInTheDocument()
	})

	/**
	 * "Choose a recording" used to force the expired status filter, which hid Available rows
	 * until a full refresh reset state. The CTA must keep the library visible.
	 */
	it("keeps available recordings visible after choosing a recording", async () => {
		profile.data = { role: "client" }
		recordings.data = [availableRecording()]
		Element.prototype.scrollIntoView = vi.fn()

		render(<RecordingsContent />)

		expect(screen.getAllByText("1AFFIDAVIT_OF_LOSS").length).toBeGreaterThan(0)

		await userEvent.click(screen.getByRole("button", { name: "Choose a recording" }))

		expect(screen.getAllByText("1AFFIDAVIT_OF_LOSS").length).toBeGreaterThan(0)
		expect(screen.getByLabelText("Status")).toHaveValue("all")
		expect(screen.queryByText("No recordings match this search.")).not.toBeInTheDocument()
	})

	it("says an extension is per appointment and covers all of its recordings", () => {
		profile.data = { role: "client" }
		recordings.data = [availableRecording()]
		render(<RecordingsContent />)

		expect(screen.getAllByText(/One payment covers all of its recordings/).length).toBeGreaterThan(
			1
		)
		expect(screen.getByText(/per appointment/)).toBeInTheDocument()
		expect(screen.queryByText(/per\s+recording/)).not.toBeInTheDocument()
		expect(screen.getByText(/Select any recording of the appointment/)).toBeInTheDocument()
	})

	describe("deleting a recording", () => {
		async function openDeleteConfirm() {
			profile.data = { role: "client" }
			recordings.data = [availableRecording()]
			deleteRecording.mockClear()
			render(<RecordingsContent />)
			await userEvent.click(screen.getAllByRole("button", { name: /More actions for/ })[0]!)
			await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
		}

		it("asks for confirmation first and deletes nothing until confirmed", async () => {
			await openDeleteConfirm()

			expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
			expect(screen.getByText("Delete this recording?")).toBeInTheDocument()
			expect(deleteRecording).not.toHaveBeenCalled()
		})

		it("deletes the chosen recording only after Delete is confirmed", async () => {
			await openDeleteConfirm()
			const dialog = await screen.findByRole("alertdialog")
			await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

			expect(deleteRecording).toHaveBeenCalledTimes(1)
			expect(deleteRecording).toHaveBeenCalledWith({
				appointmentId: "apt_1",
				fileObjectId: "file-1",
			})
		})

		it("keeps the recording when the confirmation is cancelled", async () => {
			await openDeleteConfirm()
			const dialog = await screen.findByRole("alertdialog")
			await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))

			expect(deleteRecording).not.toHaveBeenCalled()
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		})
	})
	describe("grouped by appointment and meeting", () => {
		let n = 0
		const part = (
			appointmentId: string,
			title: string,
			run: number | undefined,
			linkedAt: string
		) => {
			n += 1
			return availableRecording({
				id: `rec_${n}`,
				appointmentId,
				appointmentTitle: title,
				fileObjectId: `file-${n}`,
				fileName: `session-${n}.mp4`,
				linkedAt,
				...(run === undefined ? {} : { sessionRun: run }),
			})
		}
		const lastPreview = () =>
			previewDialog.mock.calls.at(-1)![0] as {
				recording: MeetingRecording | null
				queue?: MeetingRecording[]
				partLabels?: string[]
				open: boolean
			}

		function renderLibrary(list: MeetingRecording[]) {
			profile.data = { role: "client" }
			recordings.data = list
			previewDialog.mockClear()
			return render(<RecordingsContent />)
		}

		it("shows one card per appointment, newest first", () => {
			renderLibrary([
				part("apt_old", "Old deed", 1, "2026-01-01T00:00:00.000Z"),
				part("apt_new", "New deed", 1, "2026-09-01T00:00:00.000Z"),
			])
			expect(screen.getAllByRole("heading", { level: 3 }).map(h => h.textContent)).toEqual([
				"New deed",
				"Old deed",
			])
		})

		it("splits a rescheduled appointment into meetings, latest first, hiding the numbers of empty ones", () => {
			renderLibrary([
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				part("apt_1", "Deed", 3, "2026-09-02T01:00:00.000Z"),
				part("apt_1", "Deed", 3, "2026-09-02T02:00:00.000Z"),
				part("apt_1", "Deed", 3, "2026-09-02T03:00:00.000Z"),
			])
			expect(screen.getByText("2 meetings · 4 parts")).toBeInTheDocument()
			expect(screen.getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual([
				"Meeting 2",
				"Meeting 1 (before reschedule)",
			])
			expect(screen.getAllByText("Latest")).toHaveLength(1)
			expect(screen.queryByText(/Meeting 3/)).not.toBeInTheDocument()
			const latest = screen.getByRole("region", { name: "Meeting 2" })
			expect(within(latest).getByText("Part 1 of 3")).toBeInTheDocument()
			expect(within(latest).getByText("Part 3 of 3")).toBeInTheDocument()
		})

		it("names each part's actions by part and meeting, including the More actions trigger", async () => {
			const list = [
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T01:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T02:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T03:00:00.000Z"),
			]
			renderLibrary(list)
			// View and Download live in the part's More actions menu.
			const more = screen.getByRole("button", {
				name: "More actions for Deed, Part 2 of 3, Meeting 2",
			})
			await userEvent.click(more)
			expect(await screen.findByRole("menuitem", { name: "View" })).toBeVisible()
			expect(
				screen.getByRole("menuitem", { name: "Download Part 2 of 3, Meeting 2" })
			).toBeVisible()
			await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
			const dialog = await screen.findByRole("alertdialog")
			expect(within(dialog).getByText("Delete Part 2 of 3?")).toBeInTheDocument()
			await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))
			expect(deleteRecording).toHaveBeenLastCalledWith({
				appointmentId: "apt_1",
				fileObjectId: list[2]!.fileObjectId,
			})
		})

		it("Play all queues that meeting's parts in order", async () => {
			const list = [
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T03:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T01:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T02:00:00.000Z"),
			]
			renderLibrary(list)
			await userEvent.click(screen.getByRole("button", { name: "Play all parts of Meeting 2" }))
			expect(lastPreview().open).toBe(true)
			expect(lastPreview().queue?.map(r => r.fileObjectId)).toEqual([
				list[2]!.fileObjectId,
				list[3]!.fileObjectId,
				list[1]!.fileObjectId,
			])
		})

		it("opens a single part without a queue, and offers no Play all for a lone recording", async () => {
			renderLibrary([part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z")])
			expect(screen.queryByRole("button", { name: /Play all/ })).not.toBeInTheDocument()
			await userEvent.click(screen.getByRole("button", { name: /^More actions for Deed/ }))
			await userEvent.click(await screen.findByRole("menuitem", { name: "View" }))
			expect(lastPreview().open).toBe(true)
			expect(lastPreview().queue).toBeUndefined()
			expect(lastPreview().recording?.appointmentId).toBe("apt_1")
		})

		it("offers Play all for an appointment with several parts in one meeting", async () => {
			renderLibrary([
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				part("apt_1", "Deed", 1, "2026-09-01T02:00:00.000Z"),
			])
			expect(screen.queryByRole("heading", { level: 4 })).not.toBeInTheDocument()
			await userEvent.click(screen.getByRole("button", { name: "Play all parts of Deed" }))
			expect(lastPreview().queue).toHaveLength(2)
		})

		const expired = { accessUntil: "2020-01-01T00:00:00.000Z" }

		it("hides Play all when fewer than two parts of the meeting can still be played", () => {
			renderLibrary([
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				{ ...part("apt_1", "Deed", 1, "2026-09-01T02:00:00.000Z"), ...expired },
			])
			expect(screen.queryByRole("button", { name: /Play all/ })).not.toBeInTheDocument()
		})

		it("hides a meeting's Play all when only one of its parts is playable, but not another meeting's", () => {
			renderLibrary([
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				{ ...part("apt_1", "Deed", 1, "2026-09-01T02:00:00.000Z"), ...expired },
				part("apt_1", "Deed", 2, "2026-09-02T01:00:00.000Z"),
				part("apt_1", "Deed", 2, "2026-09-02T02:00:00.000Z"),
			])
			expect(
				screen.getByRole("button", { name: "Play all parts of Meeting 2" })
			).toBeInTheDocument()
			expect(
				screen.queryByRole("button", { name: "Play all parts of Meeting 1 (before reschedule)" })
			).not.toBeInTheDocument()
		})

		it("the Play all queue is labelled like the list, even when an expired part is skipped", async () => {
			const list = [
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				{ ...part("apt_1", "Deed", 1, "2026-09-01T02:00:00.000Z"), ...expired },
				part("apt_1", "Deed", 1, "2026-09-01T03:00:00.000Z"),
			]
			renderLibrary(list)
			await userEvent.click(screen.getByRole("button", { name: "Play all parts of Deed" }))

			expect(lastPreview().queue?.map(r => r.fileObjectId)).toEqual([
				list[0]!.fileObjectId,
				list[2]!.fileObjectId,
			])
			// The list says Part 1 of 3 and Part 3 of 3; the player must say the same.
			expect(lastPreview().partLabels).toEqual(["Part 1 of 3", "Part 3 of 3"])
		})

		it("numbers parts against the whole meeting when a filter hides some of them", async () => {
			renderLibrary([
				part("apt_1", "Deed", 1, "2026-09-01T01:00:00.000Z"),
				{ ...part("apt_1", "Deed", 1, "2026-09-01T02:00:00.000Z"), ...expired },
				part("apt_1", "Deed", 1, "2026-09-01T03:00:00.000Z"),
			])
			await userEvent.selectOptions(screen.getByLabelText("Status"), "available")

			// The expired Part 2 is filtered out, yet the others keep Part 1 of 3 and Part 3 of 3.
			expect(screen.getByText("Part 1 of 3")).toBeInTheDocument()
			expect(screen.getByText("Part 3 of 3")).toBeInTheDocument()
			expect(screen.queryByText("Part 2 of 3")).not.toBeInTheDocument()
			expect(screen.queryByText("Part 2 of 2")).not.toBeInTheDocument()
			expect(screen.getByText("3 parts")).toBeInTheDocument()
		})
	})
})
